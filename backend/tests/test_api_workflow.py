"""End-to-end MongoDB, JWT auth, incident CRUD, ML, log/CSV upload, and analytics tests."""

from __future__ import annotations

from app.core.config import get_settings
from app.core.database import mongo_manager
from tests.conftest import register_and_login


def test_health_endpoint_connected_and_unavailable_check(test_client):
    resp = test_client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["database"]["provider"] == "mongodb_atlas"
    assert body["database"]["connected"] is True
    assert body["model_version"]

    # Verify honest 503 when MongoDB is unavailable/unconfigured
    saved_override = mongo_manager._override_client
    try:
        mongo_manager.clear_client_override()
        saved_uri = get_settings().MONGODB_URI
        get_settings().MONGODB_URI = ""
        down_resp = test_client.get("/api/v1/health")
        assert down_resp.status_code == 503
        assert down_resp.json()["status"] == "degraded"
        assert down_resp.json()["database"]["connected"] is False
    finally:
        get_settings().MONGODB_URI = saved_uri
        mongo_manager.set_client_override(saved_override)


def test_registration_password_hashing_duplicate_prevention_and_auth_flow(test_client):
    email = "auth.engineer@rootcause.ai"
    reg_resp = test_client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "InitialPassword123!",
            "full_name": "Dana Scully",
        },
    )
    assert reg_resp.status_code == 201
    reg_data = reg_resp.json()
    assert reg_data["access_token"]
    assert "password_hash" not in reg_data["user"]
    assert reg_data["user"]["email"] == email

    # Verify password is bcrypt-hashed in MongoDB users collection
    db = mongo_manager.get_database()
    stored_user = db["users"].find_one({"email": email})
    assert stored_user is not None
    assert stored_user["password_hash"] != "InitialPassword123!"
    assert stored_user["password_hash"].startswith("$2")

    # Duplicate email prevented
    dup_resp = test_client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "AnotherPassword123!",
            "full_name": "Duplicate",
        },
    )
    assert dup_resp.status_code == 409

    # Wrong password rejected
    bad_login = test_client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

    # Valid login + /me + refresh + logout
    login_resp = test_client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "InitialPassword123!"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    me_resp = test_client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["user"]["email"] == email
    assert "password_hash" not in me_resp.json()["user"]

    refresh_resp = test_client.post("/api/v1/auth/refresh")
    assert refresh_resp.status_code == 200
    assert refresh_resp.json()["access_token"]

    # Password reset flow (dev mode returns dev_reset_token)
    forgot_resp = test_client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert forgot_resp.status_code == 200
    dev_token = forgot_resp.json()["dev_reset_token"]

    reset_resp = test_client.post(
        "/api/v1/auth/reset-password",
        json={"token": dev_token, "new_password": "UpdatedPassword456!"},
    )
    assert reset_resp.status_code == 200

    assert (
        test_client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "InitialPassword123!"},
        ).status_code
        == 401
    )
    assert (
        test_client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "UpdatedPassword456!"},
        ).status_code
        == 200
    )

    # Logout revokes refresh token
    assert test_client.post("/api/v1/auth/logout").status_code == 200
    assert test_client.post("/api/v1/auth/refresh").status_code == 401


def test_auth_required_and_invalid_token_rejected(test_client):
    assert test_client.get("/api/v1/incidents").status_code == 401
    assert (
        test_client.get(
            "/api/v1/incidents",
            headers={"Authorization": "Bearer invalid.jwt.token"},
        ).status_code
        == 401
    )


def test_full_incident_crud_diagnosis_isolation_and_history_workflow(test_client):
    headers_a, _ = register_and_login(test_client, email="workflow.a@rootcause.ai")
    headers_b, _ = register_and_login(test_client, email="workflow.b@rootcause.ai")

    create_payload = {
        "title": "Checkout service DB pool exhaustion",
        "description": "Orders failing with connection pool timeouts",
        "service_name": "orders-api",
        "environment": "production",
        "severity": "critical",
        "status": "open",
        "cpu_utilization": 58.0,
        "memory_utilization": 69.0,
        "disk_utilization": 67.0,
        "network_latency": 54.0,
        "error_rate": 26.0,
        "response_time": 2100.0,
        "service_availability": 84.0,
        "database_connections": 245,
        "request_rate": 320.0,
        "run_diagnosis_immediately": False,
    }
    create_resp = test_client.post("/api/v1/incidents", json=create_payload, headers=headers_a)
    assert create_resp.status_code == 201
    incident = create_resp.json()
    incident_id = incident["id"]
    assert incident["predicted_root_cause"] is None

    # Read & Update
    detail_resp = test_client.get(f"/api/v1/incidents/{incident_id}", headers=headers_a)
    assert detail_resp.status_code == 200
    assert detail_resp.json()["incident"]["title"] == create_payload["title"]

    patch_resp = test_client.patch(
        f"/api/v1/incidents/{incident_id}",
        json={"description": "Updated symptom details"},
        headers=headers_a,
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["description"] == "Updated symptom details"

    # Run diagnosis -> RF + IF + SHAP + Recommendations -> Persisted in MongoDB
    diag_resp = test_client.post(
        "/api/v1/diagnosis/run",
        json={"incident_id": incident_id},
        headers=headers_a,
    )
    assert diag_resp.status_code == 200
    diag = diag_resp.json()
    assert diag["predicted_root_cause"] == "Database Failure"
    assert diag["confidence"] > 0.5
    assert diag["anomaly"]["is_anomalous"] is True
    assert len(diag["shap_values"]) == 9
    assert len(diag["recommendations"]["actions"]) == 3

    # Add investigation note & resolve status
    note_resp = test_client.post(
        f"/api/v1/incidents/{incident_id}/notes",
        json={"note": "Increased PgBouncer max_client_conn.", "note_type": "remediation"},
        headers=headers_a,
    )
    assert note_resp.status_code == 201

    status_resp = test_client.patch(
        f"/api/v1/incidents/{incident_id}/status",
        json={"status": "resolved", "note": "Latency recovered below 150ms."},
        headers=headers_a,
    )
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "resolved"
    assert status_resp.json()["resolved_at"] is not None

    # History endpoints
    hist_resp = test_client.get(f"/api/v1/incidents/{incident_id}/history", headers=headers_a)
    assert hist_resp.status_code == 200
    hist = hist_resp.json()
    assert len(hist["diagnoses"]) >= 1
    assert len(hist["notes"]) >= 2
    assert len(hist["audit_logs"]) >= 4

    # Cross-user data isolation check
    assert test_client.get(f"/api/v1/incidents/{incident_id}", headers=headers_b).status_code == 404
    assert (
        test_client.patch(
            f"/api/v1/incidents/{incident_id}",
            json={"title": "Hijacked"},
            headers=headers_b,
        ).status_code
        == 404
    )
    assert test_client.delete(f"/api/v1/incidents/{incident_id}", headers=headers_b).status_code == 404

    # Delete by owner
    assert test_client.delete(f"/api/v1/incidents/{incident_id}", headers=headers_a).status_code == 204
    assert test_client.get(f"/api/v1/incidents/{incident_id}", headers=headers_a).status_code == 404


def test_validation_errors(test_client):
    headers, _ = register_and_login(test_client, email="validation@rootcause.ai")
    bad_payload = {
        "title": "Invalid CPU",
        "service_name": "api",
        "severity": "high",
        "cpu_utilization": 150.0,
        "memory_utilization": 50.0,
        "disk_utilization": 50.0,
        "network_latency": 20.0,
        "error_rate": 1.0,
        "response_time": 100.0,
    }
    resp = test_client.post("/api/v1/incidents", json=bad_payload, headers=headers)
    assert resp.status_code == 422


def test_anomaly_detection_and_analytics_endpoints(test_client):
    headers, _ = register_and_login(test_client, email="analytics@rootcause.ai")
    anom_resp = test_client.post(
        "/api/v1/anomalies/detect",
        json={
            "service_name": "edge-proxy",
            "cpu_utilization": 96.0,
            "memory_utilization": 92.0,
            "disk_utilization": 45.0,
            "network_latency": 480.0,
            "error_rate": 22.0,
            "response_time": 2400.0,
        },
        headers=headers,
    )
    assert anom_resp.status_code == 201
    assert anom_resp.json()["is_anomalous"] is True

    dash_resp = test_client.get("/api/v1/dashboard/summary", headers=headers)
    assert dash_resp.status_code == 200
    assert dash_resp.json()["kpis"]["detected_anomalies"] >= 1

    analytics_resp = test_client.get("/api/v1/analytics", headers=headers)
    assert analytics_resp.status_code == 200
    assert analytics_resp.json()["kpis"]["detected_anomalies"] >= 1


def test_log_and_csv_uploads(test_client):
    headers, _ = register_and_login(test_client, email="uploads@rootcause.ai")

    sample_log = (
        b"2026-12-04T12:00:01Z INFO Service booted\n"
        b"2026-12-04T12:01:05Z WARN Retrying upstream request\n"
        b"2026-12-04T12:01:10Z ERROR OutOfMemoryError: Java heap space\n"
        b"2026-12-04T12:01:12Z ERROR SQLSTATE 40P01 deadlock detected\n"
        b"2026-12-04T12:01:15Z ERROR ECONNREFUSED upstream timed out\n"
    )
    log_resp = test_client.post(
        "/api/v1/uploads/logs",
        files={"file": ("app.log", sample_log, "text/plain")},
        headers=headers,
    )
    assert log_resp.status_code == 201
    log_data = log_resp.json()
    assert log_data["oom_count"] == 1
    assert log_data["db_failure_count"] == 1
    assert log_data["timeout_count"] == 1
    assert log_data["connection_error_count"] == 1
    assert log_data["storage_path"]

    bad_log = test_client.post(
        "/api/v1/uploads/logs",
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
        headers=headers,
    )
    assert bad_log.status_code == 400

    sample_csv_resp = test_client.get("/api/v1/uploads/csv/sample")
    assert sample_csv_resp.status_code == 200
    csv_bytes = sample_csv_resp.content

    csv_resp = test_client.post(
        "/api/v1/uploads/csv",
        files={"file": ("sample.csv", csv_bytes, "text/csv")},
        headers=headers,
    )
    assert csv_resp.status_code == 201
    csv_data = csv_resp.json()
    assert csv_data["rows_processed"] == 6
    assert len(csv_data["results"]) == 6
