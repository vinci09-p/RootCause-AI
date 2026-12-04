"""Training pipeline for RootCause AI ML models.

Trains:
1. RandomForestClassifier (wrapped in leak-free StandardScaler Pipeline) for 6-class root cause diagnosis.
2. IsolationForest (with dedicated baseline StandardScaler) for telemetry anomaly detection.

Saves compact joblib artifacts and evaluation metadata under `backend/app/ml/artifacts/`.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.ml.dataset import (
    ANOMALY_FEATURE_COLUMNS,
    FEATURE_COLUMNS,
    ROOT_CAUSES,
    generate_incident_dataset,
    generate_normal_telemetry_dataset,
)

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_VERSION = "rf-if-v1.0.0"


def train_and_save_models(artifacts_dir: Path = ARTIFACTS_DIR) -> dict:
    artifacts_dir.mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------------
    # 1. Root Cause Classification (Random Forest) - strictly leak-free
    # ------------------------------------------------------------------
    X, y = generate_incident_dataset(samples_per_class=400, seed=42)
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        stratify=y,
        random_state=42,
    )

    classifier_pipeline = Pipeline(
        steps=[
            ("scaler", StandardScaler()),
            (
                "classifier",
                RandomForestClassifier(
                    n_estimators=100,
                    max_depth=12,
                    min_samples_leaf=2,
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )
    classifier_pipeline.fit(X_train, y_train)

    y_pred = classifier_pipeline.predict(X_test)
    accuracy = float(accuracy_score(y_test, y_pred))
    macro_f1 = float(f1_score(y_test, y_pred, average="macro"))
    report = classification_report(y_test, y_pred, output_dict=True)

    # Global feature importances from trained Random Forest
    rf_model: RandomForestClassifier = classifier_pipeline.named_steps["classifier"]
    feature_importances = {
        col: round(float(imp), 4)
        for col, imp in zip(FEATURE_COLUMNS, rf_model.feature_importances_)
    }

    # ------------------------------------------------------------------
    # 2. Anomaly Detection (Isolation Forest) - fit on baseline split only
    # ------------------------------------------------------------------
    normal_df = generate_normal_telemetry_dataset(n_samples=1200, seed=1042)
    normal_train, normal_val = train_test_split(normal_df, test_size=0.2, random_state=42)

    anomaly_scaler = StandardScaler()
    normal_train_scaled = anomaly_scaler.fit_transform(normal_train)
    normal_val_scaled = anomaly_scaler.transform(normal_val)

    isolation_forest = IsolationForest(
        n_estimators=100,
        contamination=0.05,
        random_state=42,
        n_jobs=-1,
    )
    isolation_forest.fit(normal_train_scaled)

    val_preds = isolation_forest.predict(normal_val_scaled)
    normal_inlier_rate = float(np.mean(val_preds == 1))

    # Validate detection on abnormal incident test slice
    abnormal_val_scaled = anomaly_scaler.transform(X_test[ANOMALY_FEATURE_COLUMNS])
    abnormal_preds = isolation_forest.predict(abnormal_val_scaled)
    incident_anomaly_detection_rate = float(np.mean(abnormal_preds == -1))

    # Persist lightweight compressed artifacts
    rf_path = artifacts_dir / "root_cause_rf.joblib"
    if_path = artifacts_dir / "anomaly_if.joblib"
    meta_path = artifacts_dir / "model_metadata.json"

    joblib.dump(classifier_pipeline, rf_path, compress=3)
    joblib.dump(
        {
            "scaler": anomaly_scaler,
            "model": isolation_forest,
            "feature_columns": ANOMALY_FEATURE_COLUMNS,
        },
        if_path,
        compress=3,
    )

    metadata = {
        "model_version": MODEL_VERSION,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_note": (
            "Evaluated on a held-out 20% split of reproducible synthetic telemetry. "
            "Synthetic-data metrics validate separation across simulated incident profiles "
            "and do not prove real-world production accuracy."
        ),
        "root_cause_classifier": {
            "algorithm": "RandomForestClassifier",
            "n_estimators": 100,
            "max_depth": 12,
            "classes": ROOT_CAUSES,
            "features": FEATURE_COLUMNS,
            "train_samples": int(len(X_train)),
            "test_samples": int(len(X_test)),
            "synthetic_test_accuracy": round(accuracy, 4),
            "synthetic_macro_f1": round(macro_f1, 4),
            "feature_importances": feature_importances,
            "per_class_f1": {
                cls: round(float(report[cls]["f1-score"]), 4)
                for cls in ROOT_CAUSES
                if cls in report
            },
        },
        "anomaly_detector": {
            "algorithm": "IsolationForest",
            "n_estimators": 100,
            "contamination": 0.05,
            "features": ANOMALY_FEATURE_COLUMNS,
            "baseline_train_samples": int(len(normal_train)),
            "baseline_val_inlier_rate": round(normal_inlier_rate, 4),
            "synthetic_incident_anomaly_rate": round(incident_anomaly_detection_rate, 4),
            "baseline_means": {
                col: round(float(m), 3)
                for col, m in zip(ANOMALY_FEATURE_COLUMNS, anomaly_scaler.mean_)
            },
            "baseline_stds": {
                col: round(float(s), 3)
                for col, s in zip(ANOMALY_FEATURE_COLUMNS, anomaly_scaler.scale_)
            },
        },
    }

    meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


if __name__ == "__main__":
    summary = train_and_save_models()
    print(json.dumps(summary, indent=2))
