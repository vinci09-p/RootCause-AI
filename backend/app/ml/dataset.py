"""Reproducible synthetic telemetry dataset generator for training and evaluation.

Note: Models trained on this synthetic dataset establish baseline behavioral patterns
for the six root cause classes and normal operational telemetry. Synthetic-data
evaluation metrics measure fidelity to these simulated telemetry profiles and do not
guarantee identical accuracy on uncalibrated real-world production telemetry.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

FEATURE_COLUMNS: list[str] = [
    "cpu_utilization",
    "memory_utilization",
    "disk_utilization",
    "network_latency",
    "error_rate",
    "response_time",
    "service_availability",
    "database_connections",
    "request_rate",
]

ANOMALY_FEATURE_COLUMNS: list[str] = [
    "cpu_utilization",
    "memory_utilization",
    "disk_utilization",
    "network_latency",
    "error_rate",
    "response_time",
]

ROOT_CAUSES: list[str] = [
    "Memory Leak",
    "CPU Overload",
    "Database Failure",
    "Network Latency",
    "Disk I/O Bottleneck",
    "Application Error",
]

FEATURE_LABELS: dict[str, str] = {
    "cpu_utilization": "CPU Utilization (%)",
    "memory_utilization": "Memory Utilization (%)",
    "disk_utilization": "Disk Utilization (%)",
    "network_latency": "Network Latency (ms)",
    "error_rate": "Error Rate (%)",
    "response_time": "Response Time (ms)",
    "service_availability": "Service Availability (%)",
    "database_connections": "Database Connections",
    "request_rate": "Request Rate (req/s)",
}


def _clip_incident_frame(df: pd.DataFrame) -> pd.DataFrame:
    df["cpu_utilization"] = df["cpu_utilization"].clip(1.0, 100.0)
    df["memory_utilization"] = df["memory_utilization"].clip(2.0, 100.0)
    df["disk_utilization"] = df["disk_utilization"].clip(2.0, 100.0)
    df["network_latency"] = df["network_latency"].clip(1.0, 5000.0)
    df["error_rate"] = df["error_rate"].clip(0.0, 100.0)
    df["response_time"] = df["response_time"].clip(5.0, 15000.0)
    df["service_availability"] = df["service_availability"].clip(0.0, 100.0)
    df["database_connections"] = df["database_connections"].round().clip(0, 1000).astype(int)
    df["request_rate"] = df["request_rate"].clip(0.0, 10000.0)
    return df


def generate_incident_dataset(
    samples_per_class: int = 400,
    seed: int = 42,
) -> tuple[pd.DataFrame, pd.Series]:
    """Generate a balanced, reproducible synthetic dataset for the 6 root causes."""
    rng = np.random.default_rng(seed)
    frames: list[pd.DataFrame] = []
    labels: list[str] = []

    n = samples_per_class

    # 1. Memory Leak: sustained high memory, GC pauses raising response time & moderate CPU
    mem_df = pd.DataFrame(
        {
            "cpu_utilization": rng.normal(64, 11, n),
            "memory_utilization": rng.normal(91, 5.5, n),
            "disk_utilization": rng.normal(46, 12, n),
            "network_latency": rng.normal(38, 16, n),
            "error_rate": rng.normal(6.5, 3.8, n),
            "response_time": rng.normal(680, 220, n),
            "service_availability": rng.normal(95.5, 2.4, n),
            "database_connections": rng.normal(62, 18, n),
            "request_rate": rng.normal(240, 75, n),
        }
    )
    frames.append(mem_df)
    labels.extend(["Memory Leak"] * n)

    # 2. CPU Overload: saturated CPU, heavy request volume, elevated latency
    cpu_df = pd.DataFrame(
        {
            "cpu_utilization": rng.normal(92, 5.0, n),
            "memory_utilization": rng.normal(63, 12, n),
            "disk_utilization": rng.normal(44, 11, n),
            "network_latency": rng.normal(42, 18, n),
            "error_rate": rng.normal(7.5, 4.0, n),
            "response_time": rng.normal(820, 260, n),
            "service_availability": rng.normal(94.8, 2.8, n),
            "database_connections": rng.normal(78, 22, n),
            "request_rate": rng.normal(780, 180, n),
        }
    )
    frames.append(cpu_df)
    labels.extend(["CPU Overload"] * n)

    # 3. Database Failure: high DB connection pressure, severe response time & errors
    db_df = pd.DataFrame(
        {
            "cpu_utilization": rng.normal(58, 13, n),
            "memory_utilization": rng.normal(68, 11, n),
            "disk_utilization": rng.normal(68, 12, n),
            "network_latency": rng.normal(55, 22, n),
            "error_rate": rng.normal(22.0, 8.5, n),
            "response_time": rng.normal(1850, 520, n),
            "service_availability": rng.normal(86.5, 6.2, n),
            "database_connections": rng.normal(225, 42, n),
            "request_rate": rng.normal(310, 90, n),
        }
    )
    frames.append(db_df)
    labels.extend(["Database Failure"] * n)

    # 4. Network Latency: high RTT, elevated end-to-end response time, moderate resource load
    net_df = pd.DataFrame(
        {
            "cpu_utilization": rng.normal(42, 12, n),
            "memory_utilization": rng.normal(48, 11, n),
            "disk_utilization": rng.normal(38, 10, n),
            "network_latency": rng.normal(420, 140, n),
            "error_rate": rng.normal(9.5, 4.5, n),
            "response_time": rng.normal(1250, 380, n),
            "service_availability": rng.normal(93.8, 3.2, n),
            "database_connections": rng.normal(54, 16, n),
            "request_rate": rng.normal(210, 70, n),
        }
    )
    frames.append(net_df)
    labels.extend(["Network Latency"] * n)

    # 5. Disk I/O Bottleneck: saturated disk utilization, iowait CPU, slow storage responses
    disk_df = pd.DataFrame(
        {
            "cpu_utilization": rng.normal(60, 12, n),
            "memory_utilization": rng.normal(58, 11, n),
            "disk_utilization": rng.normal(92, 4.8, n),
            "network_latency": rng.normal(40, 15, n),
            "error_rate": rng.normal(7.0, 3.6, n),
            "response_time": rng.normal(980, 310, n),
            "service_availability": rng.normal(94.2, 2.9, n),
            "database_connections": rng.normal(95, 25, n),
            "request_rate": rng.normal(230, 65, n),
        }
    )
    frames.append(disk_df)
    labels.extend(["Disk I/O Bottleneck"] * n)

    # 6. Application Error: high 5xx error rate & low availability without hardware saturation
    app_df = pd.DataFrame(
        {
            "cpu_utilization": rng.normal(46, 13, n),
            "memory_utilization": rng.normal(52, 12, n),
            "disk_utilization": rng.normal(41, 11, n),
            "network_latency": rng.normal(44, 18, n),
            "error_rate": rng.normal(34.0, 11.0, n),
            "response_time": rng.normal(480, 190, n),
            "service_availability": rng.normal(84.0, 6.5, n),
            "database_connections": rng.normal(64, 20, n),
            "request_rate": rng.normal(290, 95, n),
        }
    )
    frames.append(app_df)
    labels.extend(["Application Error"] * n)

    X = pd.concat(frames, ignore_index=True)
    X = _clip_incident_frame(X)[FEATURE_COLUMNS]
    y = pd.Series(labels, name="root_cause")
    return X, y


def generate_normal_telemetry_dataset(
    n_samples: int = 1200,
    seed: int = 1042,
) -> pd.DataFrame:
    """Generate healthy baseline telemetry for Isolation Forest anomaly detection."""
    rng = np.random.default_rng(seed)
    n = n_samples
    df = pd.DataFrame(
        {
            "cpu_utilization": rng.normal(38, 11, n),
            "memory_utilization": rng.normal(46, 10, n),
            "disk_utilization": rng.normal(42, 11, n),
            "network_latency": rng.normal(28, 10, n),
            "error_rate": rng.normal(0.6, 0.5, n),
            "response_time": rng.normal(145, 45, n),
        }
    )
    df["cpu_utilization"] = df["cpu_utilization"].clip(3.0, 75.0)
    df["memory_utilization"] = df["memory_utilization"].clip(5.0, 78.0)
    df["disk_utilization"] = df["disk_utilization"].clip(5.0, 78.0)
    df["network_latency"] = df["network_latency"].clip(2.0, 90.0)
    df["error_rate"] = df["error_rate"].clip(0.0, 3.0)
    df["response_time"] = df["response_time"].clip(15.0, 350.0)
    return df[ANOMALY_FEATURE_COLUMNS]
