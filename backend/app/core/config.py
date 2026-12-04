"""Application configuration via environment variables (local + Vercel serverless)."""

from __future__ import annotations

import os
import secrets
import tempfile
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_EPHEMERAL_DEV_SECRET = secrets.token_urlsafe(48)

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_ENV_FILE = _BACKEND_DIR / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE) if _ENV_FILE.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "RootCause AI"
    APP_ENV: str = "development"
    API_V1_PREFIX: str = "/api/v1"
    PORT: int = 8000

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    CROSS_SITE_COOKIES: bool = False

    # MongoDB Atlas
    MONGODB_URI: str = ""
    MONGODB_DATABASE: str = "rootcause_ai"

    # Authentication & JWT
    JWT_SECRET: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Ephemeral scratch directory when temporary file buffering is needed
    UPLOAD_STORAGE_DIR: str = "uploads"
    MAX_UPLOAD_BYTES: int = 5 * 1024 * 1024  # 5 MB

    @field_validator("ACCESS_TOKEN_EXPIRE_MINUTES")
    @classmethod
    def _validate_access_ttl(cls, value: int) -> int:
        if value < 1 or value > 1440:
            raise ValueError("ACCESS_TOKEN_EXPIRE_MINUTES must be between 1 and 1440.")
        return value

    @field_validator("REFRESH_TOKEN_EXPIRE_DAYS")
    @classmethod
    def _validate_refresh_ttl(cls, value: int) -> int:
        if value < 1 or value > 90:
            raise ValueError("REFRESH_TOKEN_EXPIRE_DAYS must be between 1 and 90.")
        return value

    @property
    def is_serverless(self) -> bool:
        return bool(os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"))

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.lower() == "production" or bool(os.environ.get("VERCEL_ENV") == "production")

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        for env_key in ("VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_BRANCH_URL"):
            host = os.environ.get(env_key, "").strip()
            if host:
                url = host if host.startswith("http") else f"https://{host}"
                if url not in origins:
                    origins.append(url)
        return origins

    @property
    def effective_jwt_secret(self) -> str:
        secret = self.JWT_SECRET.strip()
        if not secret or "GENERATE_A_SECURE" in secret:
            if self.is_production:
                raise RuntimeError("JWT_SECRET must be configured in production.")
            return _EPHEMERAL_DEV_SECRET
        return secret

    @property
    def is_mongodb_configured(self) -> bool:
        uri = self.MONGODB_URI.strip()
        if not uri:
            return False
        placeholders = ("YOUR_USERNAME", "YOUR_PASSWORD", "YOUR_CLUSTER", "<db_password>")
        return not any(marker in uri for marker in placeholders)

    @property
    def upload_dir_path(self) -> Path:
        if self.is_serverless:
            path = Path(tempfile.gettempdir()) / "rootcause_uploads"
        else:
            path = Path(self.UPLOAD_STORAGE_DIR)
            if not path.is_absolute():
                path = _BACKEND_DIR / path
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()
