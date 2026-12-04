"""Machine learning pipeline, Random Forest, Isolation Forest, and SHAP tests."""

from __future__ import annotations

from pathlib import Path

from app.ml.dataset import FEATURE_COLUMNS, ROOT_CAUSES
from app.ml.predictor import MLEngine
from app.ml.recommendations import get_recommendations
from app.ml.train import train_and_save_models


def test_training_pipeline_and_artifact_size(tmp_path: Path):
    metadata = train_and_save_models(artifacts_dir=tmp_path)

    rf_file = tmp_path / "root_cause_rf.joblib"
    if_file = tmp_path / "anomaly_if.joblib"
    meta_file = tmp_path / "model_metadata.json"

    assert rf_file.exists()
    assert if_file.exists()
    assert meta_file.exists()

    # Ensure compact artifacts (< 10 MB)
    total_bytes = rf_file.stat().st_size + if_file.stat().st_size + meta_file.stat().st_size
    assert total_bytes < 10 * 1024 * 1024

    clf_meta = metadata["root_cause_classifier"]
    assert clf_meta["classes"] == ROOT_CAUSES
    assert clf_meta["synthetic_test_accuracy"] >= 0.88
    assert clf_meta["synthetic_macro_f1"] >= 0.88

    anom_meta = metadata["anomaly_detector"]
    assert anom_meta["baseline_val_inlier_rate"] >= 0.85
    assert anom_meta["synthetic_incident_anomaly_rate"] >= 0.80


def test_ml_engine_diagnosis_shap_and_anomaly(tmp_path: Path):
    train_and_save_models(artifacts_dir=tmp_path)
    engine = MLEngine(artifacts_dir=tmp_path)

    # Clear Memory Leak signature
    mem_metrics = {
        "cpu_utilization": 62.0,
        "memory_utilization": 95.5,
        "disk_utilization": 42.0,
        "network_latency": 35.0,
        "error_rate": 6.5,
        "response_time": 720.0,
        "service_availability": 95.0,
        "database_connections": 60,
        "request_rate": 230.0,
    }
    diag = engine.diagnose(mem_metrics)
    assert diag["predicted_root_cause"] == "Memory Leak"
    assert 0.4 <= diag["confidence"] <= 1.0
    assert abs(sum(diag["class_probabilities"].values()) - 1.0) < 0.02
    assert len(diag["shap_values"]) == len(FEATURE_COLUMNS)
    assert len(diag["important_features"]) == len(FEATURE_COLUMNS)
    assert diag["recommendations"]["root_cause"] == "Memory Leak"
    assert len(diag["recommendations"]["actions"]) == 3

    anom = engine.detect_anomaly(mem_metrics)
    assert anom["is_anomalous"] is True
    assert anom["status"] == "anomalous"
    assert anom["anomaly_score"] > 0.5
    assert any(m["metric"] == "memory_utilization" for m in anom["affected_metrics"])

    # Healthy baseline telemetry should classify as normal
    normal_metrics = {
        "cpu_utilization": 34.0,
        "memory_utilization": 44.0,
        "disk_utilization": 40.0,
        "network_latency": 24.0,
        "error_rate": 0.4,
        "response_time": 135.0,
    }
    normal_anom = engine.detect_anomaly(normal_metrics)
    assert normal_anom["is_anomalous"] is False
    assert normal_anom["status"] == "normal"


def test_recommendation_determinism():
    rec1 = get_recommendations("Database Failure", {"error_rate": 25.0, "service_availability": 90.0})
    rec2 = get_recommendations("Database Failure", {"error_rate": 25.0, "service_availability": 90.0})
    assert rec1 == rec2
    assert rec1["root_cause"] == "Database Failure"
    assert len(rec1["context_alerts"]) >= 2
