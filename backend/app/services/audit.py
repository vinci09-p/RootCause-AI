"""Audit log recording helper backed by MongoDB."""

from __future__ import annotations

from typing import Any

from pymongo.database import Database

from app.repositories.mongo import utcnow


def record_audit_log(
    db: Database,
    *,
    user_id: str,
    entity_type: str,
    action: str,
    entity_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    doc = {
        "user_id": user_id,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "action": action,
        "details": details or {},
        "created_at": utcnow(),
    }
    res = db["audit_logs"].insert_one(doc)
    doc["_id"] = res.inserted_id
    return doc
