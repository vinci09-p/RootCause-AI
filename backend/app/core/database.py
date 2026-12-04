"""MongoDB Atlas connection manager, index provisioning, and FastAPI dependency."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import HTTPException, status
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.core.config import get_settings

logger = logging.getLogger("rootcause.database")


class MongoManager:
    """Reusable MongoDB client and database lifecycle manager."""

    def __init__(self) -> None:
        self._client: MongoClient | None = None
        self._override_client: Any = None
        self._indexes_initialized = False

    def set_client_override(self, client: Any) -> None:
        """Test-only hook to inject an in-memory PyMongo-compatible client."""
        self._override_client = client
        self._indexes_initialized = False

    def clear_client_override(self) -> None:
        self._override_client = None
        self._indexes_initialized = False

    def get_client(self) -> MongoClient:
        if self._override_client is not None:
            return self._override_client

        settings = get_settings()
        if not settings.is_mongodb_configured:
            raise RuntimeError(
                "MONGODB_URI is not configured. Set a valid MongoDB Atlas connection string in backend/.env."
            )

        if self._client is None:
            pool_min = 0 if settings.is_serverless else 1
            pool_max = 10 if settings.is_serverless else 20
            self._client = MongoClient(
                settings.MONGODB_URI,
                maxPoolSize=pool_max,
                minPoolSize=pool_min,
                serverSelectionTimeoutMS=5000,
                connectTimeoutMS=5000,
                tz_aware=True,
            )
        return self._client

    def get_database(self) -> Database:
        settings = get_settings()
        client = self.get_client()
        db = client[settings.MONGODB_DATABASE]
        if not self._indexes_initialized:
            self.ensure_indexes(db)
        return db

    def ping(self) -> tuple[bool, str | None]:
        try:
            client = self.get_client()
            client.admin.command("ping")
            if not self._indexes_initialized:
                settings = get_settings()
                self.ensure_indexes(client[settings.MONGODB_DATABASE])
            return True, None
        except Exception as exc:
            return False, str(exc)

    def ensure_indexes(self, db: Database) -> None:
        """Create indexes across all 8 MongoDB collections idempotently."""
        db["users"].create_index([("email", ASCENDING)], unique=True, name="uniq_users_email")

        db["profiles"].create_index([("user_id", ASCENDING)], unique=True, name="uniq_profiles_user_id")
        db["profiles"].create_index([("email", ASCENDING)], unique=True, name="uniq_profiles_email")

        db["incidents"].create_index(
            [("user_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_incidents_user_created",
        )
        db["incidents"].create_index(
            [("user_id", ASCENDING), ("status", ASCENDING)],
            name="idx_incidents_user_status",
        )
        db["incidents"].create_index(
            [("user_id", ASCENDING), ("severity", ASCENDING)],
            name="idx_incidents_user_severity",
        )

        db["diagnoses"].create_index(
            [("incident_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_diagnoses_incident",
        )
        db["diagnoses"].create_index(
            [("user_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_diagnoses_user",
        )

        db["investigation_notes"].create_index(
            [("incident_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_notes_incident",
        )
        db["investigation_notes"].create_index(
            [("user_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_notes_user",
        )

        db["anomaly_events"].create_index(
            [("user_id", ASCENDING), ("detected_at", DESCENDING)],
            name="idx_anomalies_user_detected",
        )
        db["anomaly_events"].create_index(
            [("incident_id", ASCENDING), ("detected_at", DESCENDING)],
            name="idx_anomalies_incident",
        )

        db["log_uploads"].create_index(
            [("user_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_log_uploads_user",
        )

        db["audit_logs"].create_index(
            [("user_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_audit_logs_user",
        )
        db["audit_logs"].create_index(
            [("entity_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_audit_logs_entity",
        )

        self._indexes_initialized = True

    def close(self) -> None:
        if self._client is not None:
            self._client.close()
            self._client = None
        self._indexes_initialized = False


mongo_manager = MongoManager()


def get_db() -> Database:
    """FastAPI dependency providing a verified MongoDB database handle."""
    try:
        return mongo_manager.get_database()
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except PyMongoError as exc:
        logger.error("MongoDB connection error: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="MongoDB Atlas is currently unreachable. Verify MONGODB_URI and network access.",
        ) from exc
