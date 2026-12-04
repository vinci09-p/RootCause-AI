"""MongoDB ObjectId helpers, UTC serialization, and collection repositories."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import HTTPException, status
from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def parse_object_id(raw_id: str, resource_name: str = "Resource") -> ObjectId:
    if not raw_id or not ObjectId.is_valid(raw_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{resource_name} not found.",
        )
    return ObjectId(raw_id)


def _convert_value(value: Any) -> Any:
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        return ensure_utc(value)
    if isinstance(value, list):
        return [_convert_value(item) for item in value]
    if isinstance(value, dict):
        return {k: _convert_value(v) for k, v in value.items()}
    return value


def serialize_doc(doc: dict[str, Any] | None, *, exclude: set[str] | None = None) -> dict[str, Any]:
    if doc is None:
        return {}
    out: dict[str, Any] = {}
    for key, value in doc.items():
        if exclude and key in exclude:
            continue
        if key == "_id":
            out["id"] = str(value)
        else:
            out[key] = _convert_value(value)
    return out


class IncidentRepository:
    def __init__(self, db: Database) -> None:
        self.col = db["incidents"]

    def get_owned(self, incident_id: str, user_id: str) -> dict[str, Any]:
        oid = parse_object_id(incident_id, "Incident")
        doc = self.col.find_one({"_id": oid, "user_id": user_id})
        if doc is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
        return doc

    def list_paginated(
        self,
        *,
        user_id: str,
        search: str | None = None,
        status_filter: str | None = None,
        severity: str | None = None,
        environment: str | None = None,
        root_cause: str | None = None,
        anomalous_only: bool = False,
        sort_by: str = "created_at",
        sort_dir: str = "desc",
        page: int = 1,
        page_size: int = 10,
    ) -> tuple[list[dict[str, Any]], int]:
        query: dict[str, Any] = {"user_id": user_id}
        if search:
            regex = {"$regex": search.strip(), "$options": "i"}
            query["$or"] = [
                {"title": regex},
                {"service_name": regex},
                {"description": regex},
                {"predicted_root_cause": regex},
            ]
        if status_filter and status_filter != "all":
            query["status"] = status_filter
        if severity and severity != "all":
            query["severity"] = severity
        if environment and environment != "all":
            query["environment"] = environment
        if root_cause and root_cause != "all":
            query["predicted_root_cause"] = root_cause
        if anomalous_only:
            query["is_anomalous"] = True

        allowed_sorts = {
            "created_at",
            "updated_at",
            "severity",
            "status",
            "cpu_utilization",
            "memory_utilization",
            "error_rate",
            "response_time",
            "title",
        }
        sort_field = sort_by if sort_by in allowed_sorts else "created_at"
        direction = ASCENDING if sort_dir == "asc" else DESCENDING

        total = self.col.count_documents(query)
        cursor = (
            self.col.find(query)
            .sort(sort_field, direction)
            .skip((page - 1) * page_size)
            .limit(page_size)
        )
        return [serialize_doc(doc) for doc in cursor], total
