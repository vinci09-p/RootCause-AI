"""Incident CRUD, status updates, investigation notes, and history endpoints backed by MongoDB."""

from __future__ import annotations

import math
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status
from pymongo import DESCENDING
from pymongo.database import Database

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.ml.predictor import ml_engine
from app.repositories.mongo import IncidentRepository, parse_object_id, serialize_doc, utcnow
from app.schemas.schemas import (
    AuditLogOut,
    DiagnosisOut,
    IncidentCreate,
    IncidentListResponse,
    IncidentOut,
    IncidentStatusUpdate,
    IncidentUpdate,
    NoteCreate,
    NoteOut,
)
from app.services.audit import record_audit_log

router = APIRouter(tags=["Incidents"])


def _incident_metrics_dict(doc: dict) -> dict[str, float]:
    return {
        "cpu_utilization": float(doc["cpu_utilization"]),
        "memory_utilization": float(doc["memory_utilization"]),
        "disk_utilization": float(doc["disk_utilization"]),
        "network_latency": float(doc["network_latency"]),
        "error_rate": float(doc["error_rate"]),
        "response_time": float(doc["response_time"]),
        "service_availability": float(doc["service_availability"]),
        "database_connections": float(doc["database_connections"]),
        "request_rate": float(doc["request_rate"]),
    }


@router.get("/incidents", response_model=IncidentListResponse)
def list_incidents(
    search: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    environment: str | None = Query(default=None),
    root_cause: str | None = Query(default=None),
    anomalous_only: bool = Query(default=False),
    sort_by: str = Query(default="created_at"),
    sort_dir: Literal["asc", "desc"] = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> IncidentListResponse:
    repo = IncidentRepository(db)
    docs, total = repo.list_paginated(
        user_id=current_user.id,
        search=search,
        status_filter=status_filter,
        severity=severity,
        environment=environment,
        root_cause=root_cause,
        anomalous_only=anomalous_only,
        sort_by=sort_by,
        sort_dir=sort_dir,
        page=page,
        page_size=page_size,
    )
    total_pages = max(1, math.ceil(total / page_size))
    return IncidentListResponse(
        items=[IncidentOut(**doc) for doc in docs],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.post("/incidents", response_model=IncidentOut, status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: IncidentCreate,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> IncidentOut:
    now = utcnow()
    resolved_at = now if payload.status in ("resolved", "closed") else None

    doc = {
        "user_id": current_user.id,
        "title": payload.title.strip(),
        "description": payload.description.strip() if payload.description else None,
        "service_name": payload.service_name.strip(),
        "environment": payload.environment,
        "severity": payload.severity,
        "status": payload.status,
        "cpu_utilization": payload.cpu_utilization,
        "memory_utilization": payload.memory_utilization,
        "disk_utilization": payload.disk_utilization,
        "network_latency": payload.network_latency,
        "error_rate": payload.error_rate,
        "response_time": payload.response_time,
        "service_availability": payload.service_availability,
        "database_connections": payload.database_connections,
        "request_rate": payload.request_rate,
        "predicted_root_cause": None,
        "diagnosis_confidence": None,
        "is_anomalous": False,
        "anomaly_score": None,
        "source": "manual",
        "resolved_at": resolved_at,
        "created_at": now,
        "updated_at": now,
    }

    if payload.run_diagnosis_immediately:
        metrics = _incident_metrics_dict(doc)
        diag_out = ml_engine.diagnose(metrics)
        anom_out = ml_engine.detect_anomaly(metrics)
        doc["predicted_root_cause"] = diag_out["predicted_root_cause"]
        doc["diagnosis_confidence"] = diag_out["confidence"]
        doc["is_anomalous"] = anom_out["is_anomalous"]
        doc["anomaly_score"] = anom_out["anomaly_score"]

    ins_res = db["incidents"].insert_one(doc)
    doc["_id"] = ins_res.inserted_id
    incident_id = str(ins_res.inserted_id)

    if payload.run_diagnosis_immediately:
        db["diagnoses"].insert_one(
            {
                "incident_id": incident_id,
                "user_id": current_user.id,
                "predicted_root_cause": diag_out["predicted_root_cause"],
                "confidence": diag_out["confidence"],
                "class_probabilities": diag_out["class_probabilities"],
                "important_features": diag_out["important_features"],
                "shap_values": diag_out["shap_values"],
                "explanation_summary": diag_out["explanation_summary"],
                "recommendations": diag_out["recommendations"],
                "model_version": diag_out["model_version"],
                "created_at": now,
            }
        )
        db["anomaly_events"].insert_one(
            {
                "incident_id": incident_id,
                "user_id": current_user.id,
                "service_name": doc["service_name"],
                "is_anomalous": anom_out["is_anomalous"],
                "anomaly_score": anom_out["anomaly_score"],
                "severity": anom_out["severity"],
                "affected_metrics": anom_out["affected_metrics"],
                "metrics_snapshot": metrics,
                "model_version": anom_out["model_version"],
                "detected_at": now,
            }
        )

    record_audit_log(
        db,
        user_id=current_user.id,
        entity_type="incident",
        entity_id=incident_id,
        action="create",
        details={"title": doc["title"], "severity": doc["severity"], "service": doc["service_name"]},
    )

    return IncidentOut(**serialize_doc(doc))


@router.get("/incidents/{incident_id}")
def get_incident_detail(
    incident_id: str,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    doc = IncidentRepository(db).get_owned(incident_id, current_user.id)

    diagnoses = [
        DiagnosisOut(**serialize_doc(d))
        for d in db["diagnoses"]
        .find({"incident_id": incident_id, "user_id": current_user.id})
        .sort("created_at", DESCENDING)
    ]
    notes = [
        NoteOut(**serialize_doc(n))
        for n in db["investigation_notes"]
        .find({"incident_id": incident_id, "user_id": current_user.id})
        .sort("created_at", DESCENDING)
    ]
    anomalies = [
        {
            "id": str(a["_id"]),
            "is_anomalous": a["is_anomalous"],
            "anomaly_score": a["anomaly_score"],
            "severity": a["severity"],
            "affected_metrics": a.get("affected_metrics", []),
            "model_version": a["model_version"],
            "detected_at": serialize_doc(a)["detected_at"],
        }
        for a in db["anomaly_events"]
        .find({"incident_id": incident_id, "user_id": current_user.id})
        .sort("detected_at", DESCENDING)
    ]

    return {
        "incident": IncidentOut(**serialize_doc(doc)),
        "diagnoses": diagnoses,
        "notes": notes,
        "anomaly_events": anomalies,
    }


@router.patch("/incidents/{incident_id}", response_model=IncidentOut)
def update_incident(
    incident_id: str,
    payload: IncidentUpdate,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> IncidentOut:
    repo = IncidentRepository(db)
    existing = repo.get_owned(incident_id, current_user.id)
    updates = payload.model_dump(exclude_unset=True)

    now = utcnow()
    if updates:
        updates["updated_at"] = now
        if "status" in updates:
            if updates["status"] in ("resolved", "closed") and existing.get("resolved_at") is None:
                updates["resolved_at"] = now
            elif updates["status"] not in ("resolved", "closed"):
                updates["resolved_at"] = None

        db["incidents"].update_one(
            {"_id": parse_object_id(incident_id, "Incident"), "user_id": current_user.id},
            {"$set": updates},
        )
        record_audit_log(
            db,
            user_id=current_user.id,
            entity_type="incident",
            entity_id=incident_id,
            action="update",
            details={"updated_fields": [k for k in updates.keys() if k != "updated_at"]},
        )

    refreshed = repo.get_owned(incident_id, current_user.id)
    return IncidentOut(**serialize_doc(refreshed))


@router.patch("/incidents/{incident_id}/status", response_model=IncidentOut)
def update_incident_status(
    incident_id: str,
    payload: IncidentStatusUpdate,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> IncidentOut:
    repo = IncidentRepository(db)
    existing = repo.get_owned(incident_id, current_user.id)
    prev_status = existing["status"]
    now = utcnow()

    resolved_at = (
        existing.get("resolved_at") or now
        if payload.status in ("resolved", "closed")
        else None
    )

    db["incidents"].update_one(
        {"_id": parse_object_id(incident_id, "Incident"), "user_id": current_user.id},
        {"$set": {"status": payload.status, "resolved_at": resolved_at, "updated_at": now}},
    )

    note_text = (
        payload.note.strip()
        if payload.note
        else f"Status updated from '{prev_status}' to '{payload.status}'."
    )
    db["investigation_notes"].insert_one(
        {
            "incident_id": incident_id,
            "user_id": current_user.id,
            "author_name": current_user.full_name or current_user.email,
            "note": note_text,
            "note_type": "status_change",
            "created_at": now,
        }
    )
    record_audit_log(
        db,
        user_id=current_user.id,
        entity_type="incident",
        entity_id=incident_id,
        action="status_change",
        details={"from": prev_status, "to": payload.status},
    )

    refreshed = repo.get_owned(incident_id, current_user.id)
    return IncidentOut(**serialize_doc(refreshed))


@router.delete("/incidents/{incident_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_incident(
    incident_id: str,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    repo = IncidentRepository(db)
    existing = repo.get_owned(incident_id, current_user.id)
    title = existing["title"]

    db["incidents"].delete_one({"_id": existing["_id"], "user_id": current_user.id})
    db["diagnoses"].delete_many({"incident_id": incident_id, "user_id": current_user.id})
    db["investigation_notes"].delete_many({"incident_id": incident_id, "user_id": current_user.id})
    db["anomaly_events"].delete_many({"incident_id": incident_id, "user_id": current_user.id})

    record_audit_log(
        db,
        user_id=current_user.id,
        entity_type="incident",
        entity_id=incident_id,
        action="delete",
        details={"title": title},
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/incidents/{incident_id}/notes", response_model=list[NoteOut])
def list_incident_notes(
    incident_id: str,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[NoteOut]:
    IncidentRepository(db).get_owned(incident_id, current_user.id)
    docs = (
        db["investigation_notes"]
        .find({"incident_id": incident_id, "user_id": current_user.id})
        .sort("created_at", DESCENDING)
    )
    return [NoteOut(**serialize_doc(n)) for n in docs]


@router.post("/incidents/{incident_id}/notes", response_model=NoteOut, status_code=status.HTTP_201_CREATED)
def add_incident_note(
    incident_id: str,
    payload: NoteCreate,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> NoteOut:
    IncidentRepository(db).get_owned(incident_id, current_user.id)
    doc = {
        "incident_id": incident_id,
        "user_id": current_user.id,
        "author_name": current_user.full_name or current_user.email,
        "note": payload.note.strip(),
        "note_type": payload.note_type,
        "created_at": utcnow(),
    }
    res = db["investigation_notes"].insert_one(doc)
    doc["_id"] = res.inserted_id

    record_audit_log(
        db,
        user_id=current_user.id,
        entity_type="investigation_note",
        entity_id=incident_id,
        action="add_note",
        details={"note_type": payload.note_type},
    )
    return NoteOut(**serialize_doc(doc))


@router.get("/incidents/{incident_id}/history")
def get_incident_history(
    incident_id: str,
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    doc = IncidentRepository(db).get_owned(incident_id, current_user.id)
    diagnoses = [
        DiagnosisOut(**serialize_doc(d))
        for d in db["diagnoses"]
        .find({"incident_id": incident_id, "user_id": current_user.id})
        .sort("created_at", DESCENDING)
    ]
    notes = [
        NoteOut(**serialize_doc(n))
        for n in db["investigation_notes"]
        .find({"incident_id": incident_id, "user_id": current_user.id})
        .sort("created_at", DESCENDING)
    ]
    audits = [
        AuditLogOut(**serialize_doc(a))
        for a in db["audit_logs"]
        .find({"entity_id": incident_id, "user_id": current_user.id})
        .sort("created_at", DESCENDING)
    ]
    return {
        "incident": IncidentOut(**serialize_doc(doc)),
        "diagnoses": diagnoses,
        "notes": notes,
        "audit_logs": audits,
    }


@router.get("/history")
def get_global_history(
    limit: int = Query(default=50, ge=1, le=200),
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    incidents = [
        IncidentOut(**serialize_doc(i))
        for i in db["incidents"]
        .find({"user_id": current_user.id})
        .sort("updated_at", DESCENDING)
        .limit(limit)
    ]
    diagnoses = [
        DiagnosisOut(**serialize_doc(d))
        for d in db["diagnoses"]
        .find({"user_id": current_user.id})
        .sort("created_at", DESCENDING)
        .limit(limit)
    ]
    notes = [
        NoteOut(**serialize_doc(n))
        for n in db["investigation_notes"]
        .find({"user_id": current_user.id})
        .sort("created_at", DESCENDING)
        .limit(limit)
    ]
    audits = [
        AuditLogOut(**serialize_doc(a))
        for a in db["audit_logs"]
        .find({"user_id": current_user.id})
        .sort("created_at", DESCENDING)
        .limit(limit)
    ]

    return {
        "incidents": incidents,
        "diagnoses": diagnoses,
        "notes": notes,
        "audit_logs": audits,
    }
