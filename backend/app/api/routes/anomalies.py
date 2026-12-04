"""Isolation Forest Anomaly Detection endpoints backed by MongoDB."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status
from pymongo import DESCENDING
from pymongo.database import Database

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.ml.predictor import ml_engine
from app.repositories.mongo import IncidentRepository, parse_object_id, serialize_doc, utcnow
from app.schemas.schemas import AnomalyDetectRequest, AnomalyEventOut
from app.services.audit import record_audit_log

router = APIRouter(prefix="/anomalies", tags=["Anomaly Detection"])


@router.get("", response_model=list[AnomalyEventOut])
def list_anomalies(
    anomalous_only: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[AnomalyEventOut]:
    query: dict = {"user_id": current_user.id}
    if anomalous_only:
        query["is_anomalous"] = True
    events = (
        db["anomaly_events"]
        .find(query)
        .sort("detected_at", DESCENDING)
        .limit(limit)
    )
    return [AnomalyEventOut(**serialize_doc(e)) for e in events]


@router.post("/detect", response_model=AnomalyEventOut, status_code=status.HTTP_201_CREATED)
def detect_anomaly(
    payload: AnomalyDetectRequest,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AnomalyEventOut:
    incident: dict | None = None
    if payload.incident_id:
        incident = IncidentRepository(db).get_owned(payload.incident_id, current_user.id)

    metrics = {
        "cpu_utilization": payload.cpu_utilization,
        "memory_utilization": payload.memory_utilization,
        "disk_utilization": payload.disk_utilization,
        "network_latency": payload.network_latency,
        "error_rate": payload.error_rate,
        "response_time": payload.response_time,
    }
    result = ml_engine.detect_anomaly(metrics)
    now = utcnow()

    event_doc = {
        "incident_id": str(incident["_id"]) if incident else None,
        "user_id": current_user.id,
        "service_name": incident["service_name"] if incident else payload.service_name,
        "is_anomalous": result["is_anomalous"],
        "anomaly_score": result["anomaly_score"],
        "severity": result["severity"],
        "affected_metrics": result["affected_metrics"],
        "metrics_snapshot": metrics,
        "model_version": result["model_version"],
        "detected_at": now,
    }
    ins = db["anomaly_events"].insert_one(event_doc)
    event_doc["_id"] = ins.inserted_id

    if incident is not None:
        db["incidents"].update_one(
            {"_id": parse_object_id(str(incident["_id"]), "Incident"), "user_id": current_user.id},
            {
                "$set": {
                    "is_anomalous": result["is_anomalous"],
                    "anomaly_score": result["anomaly_score"],
                    "updated_at": now,
                }
            },
        )

    record_audit_log(
        db,
        user_id=current_user.id,
        entity_type="anomaly_event",
        entity_id=str(incident["_id"]) if incident else None,
        action="detect",
        details={"is_anomalous": result["is_anomalous"], "score": result["anomaly_score"]},
    )
    return AnomalyEventOut(**serialize_doc(event_doc))
