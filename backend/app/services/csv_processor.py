"""File storage helper and CSV batch ML processing service for MongoDB."""

from __future__ import annotations

import hashlib
import io
from pathlib import Path
from typing import Any

import pandas as pd
from pymongo.database import Database

from app.ml.dataset import FEATURE_COLUMNS
from app.ml.predictor import ml_engine
from app.repositories.mongo import utcnow
from app.services.audit import record_audit_log

MAX_CSV_BYTES = 5 * 1024 * 1024
MAX_CSV_ROWS = 500

REQUIRED_METRIC_COLUMNS = [
    "cpu_utilization",
    "memory_utilization",
    "disk_utilization",
    "network_latency",
    "error_rate",
    "response_time",
]

OPTIONAL_METRIC_DEFAULTS: dict[str, float] = {
    "service_availability": 99.0,
    "database_connections": 50.0,
    "request_rate": 150.0,
}

METRIC_BOUNDS: dict[str, tuple[float, float]] = {
    "cpu_utilization": (0.0, 100.0),
    "memory_utilization": (0.0, 100.0),
    "disk_utilization": (0.0, 100.0),
    "network_latency": (0.0, 60000.0),
    "error_rate": (0.0, 100.0),
    "response_time": (0.0, 120000.0),
    "service_availability": (0.0, 100.0),
    "database_connections": (0.0, 50000.0),
    "request_rate": (0.0, 1000000.0),
}

SAMPLE_CSV_CONTENT = """title,service_name,environment,severity,cpu_utilization,memory_utilization,disk_utilization,network_latency,error_rate,response_time,service_availability,database_connections,request_rate
Checkout Heap Exhaustion,checkout-service,production,critical,65.4,94.2,44.1,36.0,7.2,790.0,94.5,64,230
Auth Worker CPU Spike,auth-service,production,high,95.8,62.0,41.5,39.0,8.4,880.0,93.2,82,890
Orders DB Pool Exhausted,orders-api,production,critical,59.1,69.5,66.2,52.0,26.5,2150.0,83.0,248,315
Search Gateway RTT Surge,search-gateway,production,high,41.0,49.0,37.0,485.0,10.2,1380.0,92.8,52,195
Telemetry Storage Saturation,metrics-ingestor,production,high,61.5,57.8,94.7,41.0,6.8,1040.0,93.9,98,240
Billing 5xx Regression,billing-api,staging,critical,44.0,51.0,39.0,42.0,38.4,510.0,81.5,60,275
"""


def compute_upload_metadata(*, filename: str, content: bytes) -> dict[str, Any]:
    """Compute stateless upload integrity metadata without requiring permanent local disk."""
    return {
        "storage_mode": "mongodb_metadata",
        "content_sha256": hashlib.sha256(content).hexdigest(),
        "storage_path": f"mongodb_metadata://{Path(filename or 'upload.bin').name}",
    }


def process_csv_upload(
    db: Database,
    *,
    user_id: str,
    filename: str,
    content: bytes,
) -> dict[str, Any]:
    ext = Path(filename or "").suffix.lower()
    if ext != ".csv":
        raise ValueError("Only .csv files are supported for batch incident processing.")
    if len(content) == 0:
        raise ValueError("Uploaded CSV file is empty.")
    if len(content) > MAX_CSV_BYTES:
        raise ValueError("CSV file exceeds maximum size of 5 MB.")

    try:
        df = pd.read_csv(io.BytesIO(content))
    except Exception as exc:
        raise ValueError(f"Failed to parse CSV file: {exc}") from exc

    if df.empty:
        raise ValueError("CSV file contains headers but no data rows.")
    if len(df) > MAX_CSV_ROWS:
        raise ValueError(f"CSV exceeds maximum batch limit of {MAX_CSV_ROWS} rows per upload.")

    df.columns = [str(col).strip().lower() for col in df.columns]

    missing_required = [col for col in REQUIRED_METRIC_COLUMNS if col not in df.columns]
    if missing_required:
        raise ValueError(
            f"Missing required metric column(s): {', '.join(missing_required)}."
        )

    for opt_col, default_val in OPTIONAL_METRIC_DEFAULTS.items():
        if opt_col not in df.columns:
            df[opt_col] = default_val

    missing_imputed_count = 0
    for col in FEATURE_COLUMNS:
        numeric_series = pd.to_numeric(df[col], errors="coerce")
        non_empty_mask = df[col].notna() & (df[col].astype(str).str.strip() != "")
        invalid_mask = non_empty_mask & numeric_series.isna()
        if invalid_mask.any():
            bad_rows = [int(i) + 2 for i in df.index[invalid_mask].tolist()[:5]]
            raise ValueError(f"Column '{col}' contains non-numeric values at CSV row(s): {bad_rows}.")

        na_count = int(numeric_series.isna().sum())
        if na_count > 0:
            missing_imputed_count += na_count
            fill_val = (
                float(numeric_series.median())
                if numeric_series.notna().any()
                else OPTIONAL_METRIC_DEFAULTS.get(col, 0.0)
            )
            numeric_series = numeric_series.fillna(fill_val)

        low, high = METRIC_BOUNDS[col]
        if ((numeric_series < low) | (numeric_series > high)).any():
            raise ValueError(f"Column '{col}' has values outside valid range [{low}, {high}].")

        df[col] = numeric_series

    upload_meta = compute_upload_metadata(filename=filename, content=content)

    results: list[dict[str, Any]] = []
    root_cause_counts: dict[str, int] = {}
    anomalous_count = 0

    for idx, row in df.iterrows():
        metrics = {col: float(row[col]) for col in FEATURE_COLUMNS}
        diagnosis_out = ml_engine.diagnose(metrics)
        anomaly_out = ml_engine.detect_anomaly(metrics)

        title = str(row.get("title") or "").strip() or f"CSV Batch Incident #{int(idx) + 1}"
        service_name = str(row.get("service_name") or "").strip() or "imported-service"
        env = str(row.get("environment") or "production").strip().lower()
        if env not in ("production", "staging", "development"):
            env = "production"

        sev = str(row.get("severity") or "").strip().lower()
        if sev not in ("low", "medium", "high", "critical"):
            sev = anomaly_out["severity"] if anomaly_out["is_anomalous"] else "medium"

        now = utcnow()
        incident_doc = {
            "user_id": user_id,
            "title": title[:255],
            "description": f"Imported via CSV batch upload ({filename}).",
            "service_name": service_name[:120],
            "environment": env,
            "severity": sev,
            "status": "open",
            "cpu_utilization": metrics["cpu_utilization"],
            "memory_utilization": metrics["memory_utilization"],
            "disk_utilization": metrics["disk_utilization"],
            "network_latency": metrics["network_latency"],
            "error_rate": metrics["error_rate"],
            "response_time": metrics["response_time"],
            "service_availability": metrics["service_availability"],
            "database_connections": int(round(metrics["database_connections"])),
            "request_rate": metrics["request_rate"],
            "predicted_root_cause": diagnosis_out["predicted_root_cause"],
            "diagnosis_confidence": diagnosis_out["confidence"],
            "is_anomalous": anomaly_out["is_anomalous"],
            "anomaly_score": anomaly_out["anomaly_score"],
            "source": "csv_batch",
            "resolved_at": None,
            "created_at": now,
            "updated_at": now,
        }
        inc_res = db["incidents"].insert_one(incident_doc)
        incident_id = str(inc_res.inserted_id)

        db["diagnoses"].insert_one(
            {
                "incident_id": incident_id,
                "user_id": user_id,
                "predicted_root_cause": diagnosis_out["predicted_root_cause"],
                "confidence": diagnosis_out["confidence"],
                "class_probabilities": diagnosis_out["class_probabilities"],
                "important_features": diagnosis_out["important_features"],
                "shap_values": diagnosis_out["shap_values"],
                "explanation_summary": diagnosis_out["explanation_summary"],
                "recommendations": diagnosis_out["recommendations"],
                "model_version": diagnosis_out["model_version"],
                "created_at": now,
            }
        )

        db["anomaly_events"].insert_one(
            {
                "incident_id": incident_id,
                "user_id": user_id,
                "service_name": service_name[:120],
                "is_anomalous": anomaly_out["is_anomalous"],
                "anomaly_score": anomaly_out["anomaly_score"],
                "severity": anomaly_out["severity"],
                "affected_metrics": anomaly_out["affected_metrics"],
                "metrics_snapshot": metrics,
                "model_version": anomaly_out["model_version"],
                "detected_at": now,
            }
        )

        cause = diagnosis_out["predicted_root_cause"]
        root_cause_counts[cause] = root_cause_counts.get(cause, 0) + 1
        if anomaly_out["is_anomalous"]:
            anomalous_count += 1

        results.append(
            {
                "row_number": int(idx) + 1,
                "incident_id": incident_id,
                "title": incident_doc["title"],
                "service_name": incident_doc["service_name"],
                "severity": incident_doc["severity"],
                "predicted_root_cause": cause,
                "confidence": diagnosis_out["confidence"],
                "is_anomalous": anomaly_out["is_anomalous"],
                "anomaly_score": anomaly_out["anomaly_score"],
                "top_recommendation": diagnosis_out["recommendations"]["actions"][0]["title"],
            }
        )

    record_audit_log(
        db,
        user_id=user_id,
        entity_type="csv_upload",
        action="batch_process",
        details={
            "filename": filename,
            "storage_mode": upload_meta["storage_mode"],
            "content_sha256": upload_meta["content_sha256"],
            "rows_processed": len(results),
            "anomalous_count": anomalous_count,
            "missing_values_imputed": missing_imputed_count,
        },
    )

    return {
        "filename": filename,
        "storage_mode": upload_meta["storage_mode"],
        "content_sha256": upload_meta["content_sha256"],
        "rows_processed": len(results),
        "anomalous_count": anomalous_count,
        "normal_count": len(results) - anomalous_count,
        "missing_values_imputed": missing_imputed_count,
        "root_cause_breakdown": root_cause_counts,
        "results": results,
    }
