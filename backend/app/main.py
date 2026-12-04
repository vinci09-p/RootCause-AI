"""FastAPI application entrypoint for RootCause AI (Vercel Serverless + Local Dev)."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import analytics, anomalies, auth, diagnosis, health, incidents, profile, uploads
from app.core.config import get_settings
from app.core.database import mongo_manager
from app.ml.predictor import ml_engine

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("rootcause")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    # In serverless environments, defer heavy warmups or keep pooled connections warm across invocations
    if not settings.is_serverless:
        logger.info("Warming ML engine and verifying MongoDB Atlas connectivity...")
        ml_engine.ensure_loaded()
        logger.info("ML engine ready: %s", ml_engine.get_model_info().get("model_version"))

        db_ok, db_err = mongo_manager.ping()
        if db_ok:
            logger.info("MongoDB Atlas connection verified and indexes ensured.")
        else:
            logger.warning("MongoDB Atlas unavailable at startup: %s", db_err)
    yield
    if not settings.is_serverless:
        mongo_manager.close()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        description="ML-Based Incident Diagnosis, Anomaly Detection & Explainability API",
        version="2.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    prefix = settings.API_V1_PREFIX
    app.include_router(health.router, prefix=prefix)
    app.include_router(auth.router, prefix=prefix)
    app.include_router(incidents.router, prefix=prefix)
    app.include_router(diagnosis.router, prefix=prefix)
    app.include_router(anomalies.router, prefix=prefix)
    app.include_router(uploads.router, prefix=prefix)
    app.include_router(analytics.router, prefix=prefix)
    app.include_router(profile.router, prefix=prefix)

    return app


app = create_app()
