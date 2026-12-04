"""Dashboard summary and MongoDB-backed analytics endpoints."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from pymongo import DESCENDING
from pymongo.database import Database

from app.core.database import get_db
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.mongo import ensure_utc, serialize_doc
from app.schemas.schemas import IncidentOut

router = APIRouter(tags=["Dashboard & Analytics"])


def _compute_analytics_payload(
    incidents: list[dict],
    anomalies: list[dict],
) -> dict:
    total = len(incidents)
    active = sum(1 for i in incidents if i.get("status") in ("open", "investigating", "mitigated"))
    resolved = sum(1 for i in incidents if i.get("status") in ("resolved", "closed"))
    critical = sum(1 for i in incidents if i.get("severity") == "critical")
    detected_anomalies = sum(1 for a in anomalies if a.get("is_anomalous"))

    resolution_minutes: list[float] = []
    for i in incidents:
        res_at = ensure_utc(i.get("resolved_at"))
        created = ensure_utc(i.get("created_at"))
        if res_at and created:
            diff_min = max(0.0, (res_at - created).total_seconds() / 60.0)
            resolution_minutes.append(diff_min)

    avg_resolution_time = (
        round(sum(resolution_minutes) / len(resolution_minutes), 1)
        if resolution_minutes
        else 0.0
    )
    resolution_rate = round((resolved / total) * 100.0, 1) if total > 0 else 0.0

    sev_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    for i in incidents:
        sev = i.get("severity", "medium")
        sev_counts[sev] = sev_counts.get(sev, 0) + 1
    severity_distribution = [
        {"name": k.capitalize(), "key": k, "value": v} for k, v in sev_counts.items()
    ]

    rc_counts: dict[str, int] = defaultdict(int)
    for i in incidents:
        label = i.get("predicted_root_cause") or "Undiagnosed"
        rc_counts[label] += 1
    root_cause_distribution = [
        {"name": k, "value": v}
        for k, v in sorted(rc_counts.items(), key=lambda x: x[1], reverse=True)
    ]

    day_buckets: dict[str, dict] = defaultdict(
        lambda: {
            "date": "",
            "incidents": 0,
            "resolved": 0,
            "critical": 0,
            "anomalies": 0,
            "cpu_sum": 0.0,
            "memory_sum": 0.0,
            "latency_sum": 0.0,
            "error_sum": 0.0,
        }
    )

    for i in incidents:
        created = ensure_utc(i.get("created_at")) or datetime.now(timezone.utc)
        day_key = created.strftime("%Y-%m-%d")
        bucket = day_buckets[day_key]
        bucket["date"] = day_key
        bucket["incidents"] += 1
        if i.get("status") in ("resolved", "closed"):
            bucket["resolved"] += 1
        if i.get("severity") == "critical":
            bucket["critical"] += 1
        bucket["cpu_sum"] += float(i.get("cpu_utilization", 0.0))
        bucket["memory_sum"] += float(i.get("memory_utilization", 0.0))
        bucket["latency_sum"] += float(i.get("network_latency", 0.0))
        bucket["error_sum"] += float(i.get("error_rate", 0.0))

    for a in anomalies:
        if a.get("is_anomalous"):
            detected_at = ensure_utc(a.get("detected_at")) or datetime.now(timezone.utc)
            day_key = detected_at.strftime("%Y-%m-%d")
            bucket = day_buckets[day_key]
            bucket["date"] = day_key
            bucket["anomalies"] += 1

    sorted_days = sorted(day_buckets.keys())
    incident_trends = []
    resolution_trends = []
    anomaly_trends = []
    system_performance_metrics = []

    for day in sorted_days:
        b = day_buckets[day]
        count = max(1, b["incidents"])
        incident_trends.append({"date": day, "total": b["incidents"], "critical": b["critical"]})
        resolution_trends.append({"date": day, "created": b["incidents"], "resolved": b["resolved"]})
        anomaly_trends.append({"date": day, "anomalies": b["anomalies"]})
        system_performance_metrics.append(
            {
                "date": day,
                "avg_cpu": round(b["cpu_sum"] / count, 1),
                "avg_memory": round(b["memory_sum"] / count, 1),
                "avg_latency": round(b["latency_sum"] / count, 1),
                "avg_error_rate": round(b["error_sum"] / count, 2),
            }
        )

    service_counts: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "anomalies": 0})
    for i in incidents:
        svc = i.get("service_name", "unknown")
        service_counts[svc]["total"] += 1
        if i.get("is_anomalous"):
            service_counts[svc]["anomalies"] += 1
    service_breakdown = [
        {"service": svc, "incidents": vals["total"], "anomalies": vals["anomalies"]}
        for svc, vals in sorted(service_counts.items(), key=lambda x: x[1]["total"], reverse=True)[:8]
    ]

    return {
        "kpis": {
            "total_incidents": total,
            "active_incidents": active,
            "resolved_incidents": resolved,
            "critical_incidents": critical,
            "detected_anomalies": detected_anomalies,
            "avg_resolution_time_minutes": avg_resolution_time,
            "resolution_rate": resolution_rate,
        },
        "incident_trends": incident_trends,
        "severity_distribution": severity_distribution,
        "root_cause_distribution": root_cause_distribution,
        "resolution_trends": resolution_trends,
        "anomaly_trends": anomaly_trends,
        "system_performance_metrics": system_performance_metrics,
        "service_breakdown": service_breakdown,
    }


@router.get("/dashboard/summary")
def get_dashboard_summary(
    severity: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    query: dict = {"user_id": current_user.id}
    if severity and severity != "all":
        query["severity"] = severity
    if status_filter and status_filter != "all":
        query["status"] = status_filter

    incidents = list(db["incidents"].find(query).sort("created_at", DESCENDING))
    anomalies = list(
        db["anomaly_events"].find({"user_id": current_user.id}).sort("detected_at", DESCENDING)
    )

    analytics = _compute_analytics_payload(incidents, anomalies)
    recent_incidents = [IncidentOut(**serialize_doc(i)) for i in incidents[:8]]

    return {
        **analytics,
        "recent_incidents": recent_incidents,
    }


@router.get("/dashboard/analytics")
@router.get("/analytics")
def get_analytics(
    db: Database = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    incidents = list(
        db["incidents"].find({"user_id": current_user.id}).sort("created_at", DESCENDING)
    )
    anomalies = list(
        db["anomaly_events"].find({"user_id": current_user.id}).sort("detected_at", DESCENDING)
    )
    return _compute_analytics_payload(incidents, anomalies)
