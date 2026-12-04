"""Pytest fixtures for RootCause AI backend tests using MongoDB-compatible in-memory client."""

from __future__ import annotations

import os
from pathlib import Path

import mongomock
import pytest
from fastapi.testclient import TestClient

TEST_JWT_SECRET = "rootcause-test-jwt-secret-key-min-32-bytes"


@pytest.fixture(scope="session")
def test_client(tmp_path_factory):
    upload_dir: Path = tmp_path_factory.mktemp("uploads")
    os.environ["APP_ENV"] = "test"
    os.environ["MONGODB_URI"] = "mongodb://localhost:27017"
    os.environ["MONGODB_DATABASE"] = "rootcause_ai_test"
    os.environ["JWT_SECRET"] = TEST_JWT_SECRET
    os.environ["JWT_ALGORITHM"] = "HS256"
    os.environ["UPLOAD_STORAGE_DIR"] = str(upload_dir)

    from app.core.config import get_settings

    get_settings.cache_clear()

    from app.core.database import mongo_manager
    from app.main import app

    mock_client = mongomock.MongoClient(tz_aware=True)
    mongo_manager.set_client_override(mock_client)

    with TestClient(app) as client:
        yield client

    mongo_manager.clear_client_override()


def register_and_login(
    client: TestClient,
    *,
    email: str,
    password: str = "StrongPass123!",
    full_name: str = "Alex Mercer",
) -> tuple[dict[str, str], str]:
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]["id"]
