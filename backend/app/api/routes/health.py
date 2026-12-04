"""Health check endpoint with live MongoDB Atlas connectivity check."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Response, status

from app.core.config import get_settings
from app.core.database import mongo_manager
from app.ml.predictor import ml_engine

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check(response: Response) -> dict:
    settings = get_settings()
    model_info = ml_engine.get_model_info()
    db_ok, db_error = mongo_manager.ping()

    if not db_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return {
        "status": "ok" if db_ok else "degraded",
        "service": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "database": {
            "provider": "mongodb_atlas",
            "database": settings.MONGODB_DATABASE,
            "connected": db_ok,
            "error": db_error,
        },
        "model_version": model_info.get("model_version"),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
