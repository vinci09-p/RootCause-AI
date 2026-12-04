"""Pydantic v2 request and response schemas for MongoDB Atlas documents."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


SeverityType = Literal["low", "medium", "high", "critical"]
StatusType = Literal["open", "investigating", "mitigated", "resolved", "closed"]
EnvironmentType = Literal["production", "staging", "development"]
NoteType = Literal["investigation", "status_change", "diagnosis", "remediation"]


# ==========================================
# Authentication Schemas
# ==========================================
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    organization: str | None = Field(default="RootCause Engineering", max_length=150)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str | None = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)
    new_password: str = Field(..., min_length=8, max_length=128)


class UserPublicOut(BaseModel):
    id: str
    email: EmailStr
    full_name: str | None = None
    role: str = "engineer"
    is_active: bool = True
    created_at: datetime


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserPublicOut


# ==========================================
# Incident & ML Schemas
# ==========================================
class IncidentMetricsInput(BaseModel):
    cpu_utilization: float = Field(..., ge=0.0, le=100.0)
    memory_utilization: float = Field(..., ge=0.0, le=100.0)
    disk_utilization: float = Field(..., ge=0.0, le=100.0)
    network_latency: float = Field(..., ge=0.0, le=60000.0)
    error_rate: float = Field(..., ge=0.0, le=100.0)
    response_time: float = Field(..., ge=0.0, le=120000.0)
    service_availability: float = Field(99.9, ge=0.0, le=100.0)
    database_connections: int = Field(50, ge=0, le=50000)
    request_rate: float = Field(100.0, ge=0.0, le=1000000.0)


class IncidentCreate(IncidentMetricsInput):
    title: str = Field(..., min_length=3, max_length=255)
    description: str | None = Field(default=None, max_length=4000)
    service_name: str = Field(..., min_length=2, max_length=120)
    environment: EnvironmentType = "production"
    severity: SeverityType = "high"
    status: StatusType = "open"
    run_diagnosis_immediately: bool = False


class IncidentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=255)
    description: str | None = Field(default=None, max_length=4000)
    service_name: str | None = Field(default=None, min_length=2, max_length=120)
    environment: EnvironmentType | None = None
    severity: SeverityType | None = None
    status: StatusType | None = None
    cpu_utilization: float | None = Field(default=None, ge=0.0, le=100.0)
    memory_utilization: float | None = Field(default=None, ge=0.0, le=100.0)
    disk_utilization: float | None = Field(default=None, ge=0.0, le=100.0)
    network_latency: float | None = Field(default=None, ge=0.0, le=60000.0)
    error_rate: float | None = Field(default=None, ge=0.0, le=100.0)
    response_time: float | None = Field(default=None, ge=0.0, le=120000.0)
    service_availability: float | None = Field(default=None, ge=0.0, le=100.0)
    database_connections: int | None = Field(default=None, ge=0, le=50000)
    request_rate: float | None = Field(default=None, ge=0.0, le=1000000.0)


class IncidentStatusUpdate(BaseModel):
    status: StatusType
    note: str | None = Field(default=None, max_length=2000)


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    description: str | None = None
    service_name: str
    environment: str
    severity: str
    status: str
    cpu_utilization: float
    memory_utilization: float
    disk_utilization: float
    network_latency: float
    error_rate: float
    response_time: float
    service_availability: float
    database_connections: int
    request_rate: float
    predicted_root_cause: str | None = None
    diagnosis_confidence: float | None = None
    is_anomalous: bool = False
    anomaly_score: float | None = None
    source: str = "manual"
    resolved_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class IncidentListResponse(BaseModel):
    items: list[IncidentOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class DiagnosisRunRequest(BaseModel):
    incident_id: str | None = None
    metrics: IncidentMetricsInput | None = None


class DiagnosisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str | None = None
    incident_id: str | None = None
    predicted_root_cause: str
    confidence: float
    class_probabilities: dict[str, float]
    important_features: list[dict[str, Any]]
    shap_values: list[dict[str, Any]]
    explanation_summary: str
    recommendations: dict[str, Any]
    model_version: str
    anomaly: dict[str, Any] | None = None
    created_at: datetime | None = None


class BatchDiagnosisRequest(BaseModel):
    incident_ids: list[str] = Field(..., min_length=1, max_length=100)


class AnomalyDetectRequest(BaseModel):
    incident_id: str | None = None
    service_name: str = Field(default="api-gateway", min_length=1, max_length=120)
    cpu_utilization: float = Field(..., ge=0.0, le=100.0)
    memory_utilization: float = Field(..., ge=0.0, le=100.0)
    disk_utilization: float = Field(..., ge=0.0, le=100.0)
    network_latency: float = Field(..., ge=0.0, le=60000.0)
    error_rate: float = Field(..., ge=0.0, le=100.0)
    response_time: float = Field(..., ge=0.0, le=120000.0)


class AnomalyEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str | None = None
    service_name: str
    is_anomalous: bool
    anomaly_score: float
    severity: str
    affected_metrics: list[dict[str, Any]]
    metrics_snapshot: dict[str, Any]
    model_version: str
    detected_at: datetime


class NoteCreate(BaseModel):
    note: str = Field(..., min_length=2, max_length=4000)
    note_type: NoteType = "investigation"


class NoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    user_id: str
    author_name: str | None = None
    note: str
    note_type: str
    created_at: datetime


class LogUploadOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str | None = None
    filename: str
    file_type: str
    file_size_bytes: int
    storage_path: str | None = None
    storage_mode: str = "mongodb_metadata"
    content_sha256: str | None = None
    total_lines: int
    error_count: int
    warning_count: int
    exception_count: int
    timeout_count: int
    db_failure_count: int
    connection_error_count: int
    oom_count: int
    parsed_entries: list[dict[str, Any]]
    summary: str | None = None
    created_at: datetime


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    email: str
    full_name: str | None = None
    role: str
    organization: str
    avatar_url: str | None = None
    notification_preferences: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    role: str | None = Field(default=None, min_length=1, max_length=100)
    organization: str | None = Field(default=None, min_length=1, max_length=150)
    notification_preferences: dict[str, bool] | None = None


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    entity_type: str
    entity_id: str | None = None
    action: str
    details: dict[str, Any]
    created_at: datetime
