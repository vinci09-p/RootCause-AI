"""ML Diagnosis, SHAP Explainability, and Batch Diagnosis endpoints backed by MongoDB."""

from __future__ import annotations

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo import DESCENDING
from pymongo.database import Database

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.ml.predictor import ml_engine
from app.repositories.mongo import IncidentRepository, serialize_doc, utcnow
from app.schemas.schemas import BatchDiagnosisRequest, DiagnosisOut, DiagnosisRunRequest
from app.services.audit import record_audit_log

router = APIRouter(prefix="/diagnosis", tags=["ML Diagnosis"])


@router.get("/model-info")
def get_model_info(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    return ml_engine.get_model_info()


@router.get("/latest", response_model=list[DiagnosisOut])
def get_latest_diagnoses(
    limit: int = Query(default=20, ge=1, le=100),
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[DiagnosisOut]:
    rows = (
        db["diagnoses"]
        .find({"user_id": current_user.id})
        .sort("created_at", DESCENDING)
        .limit(limit)
    )
    return [DiagnosisOut(**serialize_doc(r)) for r in rows]


@router.post("/run", response_model=DiagnosisOut)
def run_diagnosis(
    payload: DiagnosisRunRequest,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> DiagnosisOut:
    incident: dict | None = None
    if payload.incident_id:
        incident = IncidentRepository(db).get_owned(payload.incident_id, current_user.id)
        metrics = {
            "cpu_utilization": float(incident["cpu_utilization"]),
            "memory_utilization": float(incident["memory_utilization"]),
            "disk_utilization": float(incident["disk_utilization"]),
            "network_latency": float(incident["network_latency"]),
            "error_rate": float(incident["error_rate"]),
            "response_time": float(incident["response_time"]),
            "service_availability": float(incident["service_availability"]),
            "database_connections": float(incident["database_connections"]),
            "request_rate": float(incident["request_rate"]),
        }
    elif payload.metrics is not None:
        metrics = {k: float(v) for k, v in payload.metrics.model_dump().items()}
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Either 'incident_id' or 'metrics' must be provided.",
        )

    diag_result = ml_engine.diagnose(metrics)
    anom_result = ml_engine.detect_anomaly(metrics)
    now = utcnow()

    if incident is not None:
        incident_id = str(incident["_id"])
        db["incidents"].update_one(
            {"_id": incident["_id"], "user_id": current_user.id},
            {
                "$set": {
                    "predicted_root_cause": diag_result["predicted_root_cause"],
                    "diagnosis_confidence": diag_result["confidence"],
                    "is_anomalous": anom_result["is_anomalous"],
                    "anomaly_score": anom_result["anomaly_score"],
                    "updated_at": now,
                }
            },
        )

        diag_doc = {
            "incident_id": incident_id,
            "user_id": current_user.id,
            "predicted_root_cause": diag_result["predicted_root_cause"],
            "confidence": diag_result["confidence"],
            "class_probabilities": diag_result["class_probabilities"],
            "important_features": diag_result["important_features"],
            "shap_values": diag_result["shap_values"],
            "explanation_summary": diag_result["explanation_summary"],
            "recommendations": diag_result["recommendations"],
            "model_version": diag_result["model_version"],
            "created_at": now,
        }
        diag_res = db["diagnoses"].insert_one(diag_doc)
        diag_doc["_id"] = diag_res.inserted_id

        db["anomaly_events"].insert_one(
            {
                "incident_id": incident_id,
                "user_id": current_user.id,
                "service_name": incident["service_name"],
                "is_anomalous": anom_result["is_anomalous"],
                "anomaly_score": anom_result["anomaly_score"],
                "severity": anom_result["severity"],
                "affected_metrics": anom_result["affected_metrics"],
                "metrics_snapshot": metrics,
                "model_version": anom_result["model_version"],
                "detected_at": now,
            }
        )
        db["investigation_notes"].insert_one(
            {
                "incident_id": incident_id,
                "user_id": current_user.id,
                "author_name": "RootCause ML Engine",
                "note": diag_result["explanation_summary"],
                "note_type": "diagnosis",
                "created_at": now,
            }
        )
        record_audit_log(
            db,
            user_id=current_user.id,
            entity_type="diagnosis",
            entity_id=incident_id,
            action="run_diagnosis",
            details={
                "predicted_root_cause": diag_result["predicted_root_cause"],
                "confidence": diag_result["confidence"],
            },
        )

        out = DiagnosisOut(**serialize_doc(diag_doc))
        out.anomaly = anom_result
        return out

    record_audit_log(
        db,
        user_id=current_user.id,
        entity_type="diagnosis",
        action="run_adhoc_diagnosis",
        details={
            "predicted_root_cause": diag_result["predicted_root_cause"],
            "confidence": diag_result["confidence"],
        },
    )
    return DiagnosisOut(**diag_result, anomaly=anom_result)


@router.post("/batch")
def run_batch_diagnosis(
    payload: BatchDiagnosisRequest,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    valid_oids = [ObjectId(iid) for iid in payload.incident_ids if ObjectId.is_valid(iid)]
    if not valid_oids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No matching incidents found for batch diagnosis.",
        )

    incidents = list(
        db["incidents"].find({"_id": {"$in": valid_oids}, "user_id": current_user.id})
    )
    if not incidents:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No matching incidents found for batch diagnosis.",
        )

    now = utcnow()
    results = []
    for incident in incidents:
        incident_id = str(incident["_id"])
        metrics = {
            "cpu_utilization": float(incident["cpu_utilization"]),
            "memory_utilization": float(incident["memory_utilization"]),
            "disk_utilization": float(incident["disk_utilization"]),
            "network_latency": float(incident["network_latency"]),
            "error_rate": float(incident["error_rate"]),
            "response_time": float(incident["response_time"]),
            "service_availability": float(incident["service_availability"]),
            "database_connections": float(incident["database_connections"]),
            "request_rate": float(incident["request_rate"]),
        }
        diag_result = ml_engine.diagnose(metrics)
        anom_result = ml_engine.detect_anomaly(metrics)

        db["incidents"].update_one(
            {"_id": incident["_id"], "user_id": current_user.id},
            {
                "$set": {
                    "predicted_root_cause": diag_result["predicted_root_cause"],
                    "diagnosis_confidence": diag_result["confidence"],
                    "is_anomalous": anom_result["is_anomalous"],
                    "anomaly_score": anom_result["anomaly_score"],
                    "updated_at": now,
                }
            },
        )
        db["diagnoses"].insert_one(
            {
                "incident_id": incident_id,
                "user_id": current_user.id,
                "predicted_root_cause": diag_result["predicted_root_cause"],
                "confidence": diag_result["confidence"],
                "class_probabilities": diag_result["class_probabilities"],
                "important_features": diag_result["important_features"],
                "shap_values": diag_result["shap_values"],
                "explanation_summary": diag_result["explanation_summary"],
                "recommendations": diag_result["recommendations"],
                "model_version": diag_result["model_version"],
                "created_at": now,
            }
        )
        results.append(
            {
                "incident_id": incident_id,
                "title": incident["title"],
                "predicted_root_cause": diag_result["predicted_root_cause"],
                "confidence": diag_result["confidence"],
                "is_anomalous": anom_result["is_anomalous"],
                "anomaly_score": anom_result["anomaly_score"],
            }
        )

    record_audit_log(
        db,
        user_id=current_user.id,
        entity_type="diagnosis",
        action="batch_diagnosis",
        details={"count": len(results)},
    )
    return {"processed": len(results), "results": results}
