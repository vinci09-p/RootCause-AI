"""Deterministic recommendation engine mapping root causes to corrective actions."""

from __future__ import annotations

from typing import Any

RECOMMENDATION_CATALOG: dict[str, dict[str, Any]] = {
    "Memory Leak": {
        "summary": "Heap or native memory consumption is growing without timely reclamation, triggering GC stalls or OOM risk.",
        "actions": [
            {
                "priority": "P0",
                "category": "Immediate Mitigation",
                "title": "Perform rolling restart of affected service pods/workers",
                "description": "Drain connections gracefully and recycle instances exceeding 85% RSS/heap utilization to restore headroom.",
            },
            {
                "priority": "P1",
                "category": "Diagnostics",
                "title": "Capture heap dump and allocation flamegraph",
                "description": "Compare two heap snapshots 15 minutes apart to isolate retained object graphs, unclosed streams, or unbounded caches.",
            },
            {
                "priority": "P2",
                "category": "Permanent Fix",
                "title": "Enforce bounded caches and explicit resource cleanup",
                "description": "Add max-size/TTL eviction to in-memory caches, close DB/HTTP clients in finally blocks, and tighten memory limits.",
            },
        ],
    },
    "CPU Overload": {
        "summary": "Compute cores are saturated by high request concurrency, lock contention, or expensive execution paths.",
        "actions": [
            {
                "priority": "P0",
                "category": "Immediate Mitigation",
                "title": "Scale out compute replicas and shed non-critical traffic",
                "description": "Trigger horizontal autoscaling or increase worker count and enable rate limiting on expensive endpoints.",
            },
            {
                "priority": "P1",
                "category": "Diagnostics",
                "title": "Profile hot CPU threads and regex/serialization loops",
                "description": "Collect continuous CPU profile (pprof/py-spy) to identify tight loops, N+1 serialization, or thread-pool starvation.",
            },
            {
                "priority": "P2",
                "category": "Permanent Fix",
                "title": "Optimize hot paths and offload synchronous workloads",
                "description": "Cache computed responses, move heavy tasks to async background queues, and tune HPA CPU target thresholds.",
            },
        ],
    },
    "Database Failure": {
        "summary": "Database connection pool exhaustion, lock contention, or query latency spikes are cascading into service errors.",
        "actions": [
            {
                "priority": "P0",
                "category": "Immediate Mitigation",
                "title": "Inspect active locks and terminate runaway queries",
                "description": "Check pg_stat_activity / connection pool saturation, kill long-running blocking queries, and verify primary DB health.",
            },
            {
                "priority": "P1",
                "category": "Diagnostics",
                "title": "Analyze slow query plans and connection pool metrics",
                "description": "Run EXPLAIN ANALYZE on top time-consuming queries and inspect wait events, deadlocks, and pool checkout wait times.",
            },
            {
                "priority": "P2",
                "category": "Permanent Fix",
                "title": "Add connection pooling (PgBouncer) and missing indexes",
                "description": "Bound per-instance pool size, add composite indexes for slow predicates, and route read-heavy queries to replicas.",
            },
        ],
    },
    "Network Latency": {
        "summary": "Elevated round-trip network latency or packet loss between services is inflating end-to-end request duration.",
        "actions": [
            {
                "priority": "P0",
                "category": "Immediate Mitigation",
                "title": "Reroute traffic away from degraded AZ or upstream hop",
                "description": "Shift ingress/service mesh weights to healthy availability zones and enforce strict upstream request timeouts.",
            },
            {
                "priority": "P1",
                "category": "Diagnostics",
                "title": "Trace cross-AZ hops, DNS resolution, and TCP retransmits",
                "description": "Check traceroute/mtr, TLS handshake duration, DNS lookup latency, and NIC packet drop counters.",
            },
            {
                "priority": "P2",
                "category": "Permanent Fix",
                "title": "Enable HTTP/2 keep-alive pooling and circuit breakers",
                "description": "Co-locate chatty microservices in the same zone, reuse persistent connections, and add jittered retries with circuit breaking.",
            },
        ],
    },
    "Disk I/O Bottleneck": {
        "summary": "Storage throughput or disk capacity is saturated, causing high iowait and slow read/write operations.",
        "actions": [
            {
                "priority": "P0",
                "category": "Immediate Mitigation",
                "title": "Purge rotated logs/temp artifacts and pause batch compaction",
                "description": "Free disk space on saturated volumes immediately and throttle non-critical background backup or indexing jobs.",
            },
            {
                "priority": "P1",
                "category": "Diagnostics",
                "title": "Inspect IOPS, queue depth, and top disk-writing processes",
                "description": "Run iostat/iotop to separate read vs write saturation, check WAL/swap activity, and verify EBS/NVMe burst credits.",
            },
            {
                "priority": "P2",
                "category": "Permanent Fix",
                "title": "Provision higher IOPS volumes and buffer writes asynchronously",
                "description": "Move high-churn logs off root volumes, enable log compression/retention policies, and upgrade storage throughput tier.",
            },
        ],
    },
    "Application Error": {
        "summary": "Elevated failure rates indicate unhandled exceptions, bad deployments, dependency contract breaks, or misconfiguration.",
        "actions": [
            {
                "priority": "P0",
                "category": "Immediate Mitigation",
                "title": "Roll back recent deployment or toggle faulty feature flag",
                "description": "Compare error spikes against recent release timestamps and revert the latest artifact or disable failing feature paths.",
            },
            {
                "priority": "P1",
                "category": "Diagnostics",
                "title": "Correlate top stack traces, HTTP 5xx endpoints, and release SHA",
                "description": "Group exceptions by signature in application logs and verify downstream API schema or secret/config validity.",
            },
            {
                "priority": "P2",
                "category": "Permanent Fix",
                "title": "Add canary rollouts, contract tests, and graceful fallbacks",
                "description": "Implement automated canary error-budget rollback, defensive input validation, and structured exception boundaries.",
            },
        ],
    },
}


def get_recommendations(
    root_cause: str,
    metrics: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Return structured, deterministic remediation actions for a predicted root cause."""
    template = RECOMMENDATION_CATALOG.get(
        root_cause,
        RECOMMENDATION_CATALOG["Application Error"],
    )
    actions = [dict(item) for item in template["actions"]]

    context_flags: list[str] = []
    if metrics:
        if metrics.get("error_rate", 0) >= 20:
            context_flags.append("High error rate (>=20%): prioritize traffic shedding or rollback immediately.")
        if metrics.get("service_availability", 100) < 95:
            context_flags.append("SLA degradation (<95% availability): escalate to on-call incident commander.")
        if metrics.get("memory_utilization", 0) >= 90:
            context_flags.append("Critical memory pressure (>=90%): OOM kill imminent.")
        if metrics.get("disk_utilization", 0) >= 90:
            context_flags.append("Critical disk pressure (>=90%): write failures likely.")

    return {
        "root_cause": root_cause,
        "summary": template["summary"],
        "context_alerts": context_flags,
        "actions": actions,
    }
