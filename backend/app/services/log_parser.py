"""Log file (.log, .txt, .csv) validation and pattern extraction service."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

ALLOWED_LOG_EXTENSIONS = {".log", ".txt", ".csv"}
MAX_LOG_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_STORED_ENTRIES = 500

TIMESTAMP_RE = re.compile(
    r"(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)"
)
ERROR_RE = re.compile(r"\b(ERROR|FATAL|CRITICAL|HTTP\s+5\d{2}|500|502|503|504)\b", re.IGNORECASE)
WARNING_RE = re.compile(r"\b(WARN|WARNING|DEPRECATED|RETRYING)\b", re.IGNORECASE)
EXCEPTION_RE = re.compile(
    r"\b(Exception|Traceback|Unhandled|NullPointerException|KeyError|ValueError|RuntimeError|Panic)\b",
    re.IGNORECASE,
)
TIMEOUT_RE = re.compile(
    r"\b(timeout|timed out|ETIMEDOUT|DeadlineExceeded|context deadline exceeded|504)\b",
    re.IGNORECASE,
)
DB_FAILURE_RE = re.compile(
    r"\b(deadlock|too many connections|pool exhausted|connection pool|SQLSTATE|psycopg|database.*error|lock wait timeout|ORA-\d+)\b",
    re.IGNORECASE,
)
CONN_ERR_RE = re.compile(
    r"\b(ECONNREFUSED|ECONNRESET|connection refused|connection reset|broken pipe|network unreachable|bad gateway|502|503)\b",
    re.IGNORECASE,
)
OOM_RE = re.compile(
    r"\b(OutOfMemory|OOMKilled|MemoryError|Java heap space|out of memory|Cannot allocate memory)\b",
    re.IGNORECASE,
)


def validate_log_file(filename: str, content: bytes) -> str:
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_LOG_EXTENSIONS:
        raise ValueError(f"Unsupported file extension '{ext or 'none'}'. Allowed: .log, .txt, .csv")
    if len(content) == 0:
        raise ValueError("Uploaded log file is empty.")
    if len(content) > MAX_LOG_BYTES:
        raise ValueError(f"File size exceeds maximum limit of {MAX_LOG_BYTES // (1024 * 1024)} MB.")
    if b"\x00" in content[:4096]:
        raise ValueError("Binary file detected; only plain-text .log, .txt, or .csv logs are supported.")
    return ext


def parse_log_content(filename: str, content: bytes) -> dict[str, Any]:
    ext = validate_log_file(filename, content)

    try:
        text = content.decode("utf-8")
    except UnicodeDecodeError:
        text = content.decode("latin-1", errors="replace")

    lines = text.splitlines()
    total_lines = len(lines)

    counts = {
        "error": 0,
        "warning": 0,
        "exception": 0,
        "timeout": 0,
        "db_failure": 0,
        "connection_error": 0,
        "oom": 0,
    }

    entries: list[dict[str, Any]] = []

    for idx, raw_line in enumerate(lines, start=1):
        line = raw_line.strip()
        if not line:
            continue

        categories: list[str] = []
        if OOM_RE.search(line):
            counts["oom"] += 1
            categories.append("oom")
        if DB_FAILURE_RE.search(line):
            counts["db_failure"] += 1
            categories.append("db_failure")
        if TIMEOUT_RE.search(line):
            counts["timeout"] += 1
            categories.append("timeout")
        if CONN_ERR_RE.search(line):
            counts["connection_error"] += 1
            categories.append("connection_error")
        if EXCEPTION_RE.search(line):
            counts["exception"] += 1
            categories.append("exception")

        level = "INFO"
        if ERROR_RE.search(line) or any(c in categories for c in ("oom", "db_failure", "exception")):
            counts["error"] += 1
            level = "ERROR"
        elif WARNING_RE.search(line) or categories:
            counts["warning"] += 1
            level = "WARN"

        ts_match = TIMESTAMP_RE.search(line)
        timestamp = ts_match.group(1) if ts_match else None

        if len(entries) < MAX_STORED_ENTRIES and (level in ("ERROR", "WARN") or categories or idx <= 50):
            entries.append(
                {
                    "line_number": idx,
                    "timestamp": timestamp,
                    "level": level,
                    "categories": categories,
                    "message": line[:600],
                }
            )

    # Derive factual diagnostic summary from observed log event counts
    signals: list[str] = []
    if counts["oom"] > 0:
        signals.append(f"{counts['oom']} OOM/memory exhaustion event(s)")
    if counts["db_failure"] > 0:
        signals.append(f"{counts['db_failure']} database failure event(s)")
    if counts["timeout"] > 0:
        signals.append(f"{counts['timeout']} timeout event(s)")
    if counts["connection_error"] > 0:
        signals.append(f"{counts['connection_error']} connection error(s)")
    if counts["exception"] > 0:
        signals.append(f"{counts['exception']} exception trace(s)")

    signal_str = ", ".join(signals) if signals else "no critical failure signatures detected"
    summary = (
        f"Parsed {total_lines} lines ({counts['error']} errors, {counts['warning']} warnings). "
        f"Key signals: {signal_str}."
    )

    return {
        "file_type": ext.lstrip("."),
        "file_size_bytes": len(content),
        "total_lines": total_lines,
        "error_count": counts["error"],
        "warning_count": counts["warning"],
        "exception_count": counts["exception"],
        "timeout_count": counts["timeout"],
        "db_failure_count": counts["db_failure"],
        "connection_error_count": counts["connection_error"],
        "oom_count": counts["oom"],
        "parsed_entries": entries,
        "summary": summary,
    }
