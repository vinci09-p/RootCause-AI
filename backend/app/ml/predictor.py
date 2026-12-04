"""Runtime ML inference engine for root cause diagnosis, anomaly detection, and SHAP explainability."""

from __future__ import annotations

import json
import math
import os
import tempfile
from pathlib import Path
from threading import Lock
from typing import Any

import joblib
import numpy as np
import pandas as pd
import shap

from app.ml.dataset import ANOMALY_FEATURE_COLUMNS, FEATURE_COLUMNS, FEATURE_LABELS
from app.ml.recommendations import get_recommendations
from app.ml.train import ARTIFACTS_DIR, MODEL_VERSION, train_and_save_models


class MLEngine:
    """Thread-safe lazy loader and inference runner for trained ML artifacts."""

    def __init__(self, artifacts_dir: Path = ARTIFACTS_DIR) -> None:
        self.artifacts_dir = artifacts_dir
        self._lock = Lock()
        self._loaded = False
        self.classifier_pipeline = None
        self.anomaly_bundle: dict[str, Any] | None = None
        self.explainer: shap.TreeExplainer | None = None
        self.metadata: dict[str, Any] = {}

    def ensure_loaded(self) -> None:
        if self._loaded:
            return
        with self._lock:
            if self._loaded:
                return
            rf_path = self.artifacts_dir / "root_cause_rf.joblib"
            if_path = self.artifacts_dir / "anomaly_if.joblib"
            meta_path = self.artifacts_dir / "model_metadata.json"

            if not (rf_path.exists() and if_path.exists() and meta_path.exists()):
                target_dir = self.artifacts_dir
                if os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"):
                    target_dir = Path(tempfile.gettempdir()) / "rootcause_ml_artifacts"
                train_and_save_models(target_dir)
                rf_path = target_dir / "root_cause_rf.joblib"
                if_path = target_dir / "anomaly_if.joblib"
                meta_path = target_dir / "model_metadata.json"

            self.classifier_pipeline = joblib.load(rf_path)
            self.anomaly_bundle = joblib.load(if_path)
            self.metadata = json.loads(meta_path.read_text(encoding="utf-8"))

            rf_model = self.classifier_pipeline.named_steps["classifier"]
            # Avoid multiprocessing worker spawns in constrained serverless containers
            if os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"):
                rf_model.n_jobs = 1
                self.anomaly_bundle["model"].n_jobs = 1
            self.explainer = shap.TreeExplainer(rf_model)
            self._loaded = True

    def _metrics_frame(self, metrics: dict[str, float]) -> pd.DataFrame:
        row = {col: float(metrics[col]) for col in FEATURE_COLUMNS}
        return pd.DataFrame([row], columns=FEATURE_COLUMNS)

    def diagnose(self, metrics: dict[str, float]) -> dict[str, Any]:
        """Run Random Forest classification, SHAP TreeExplainer, and deterministic recommendations."""
        self.ensure_loaded()
        assert self.classifier_pipeline is not None
        assert self.explainer is not None

        df = self._metrics_frame(metrics)
        scaler = self.classifier_pipeline.named_steps["scaler"]
        rf_model = self.classifier_pipeline.named_steps["classifier"]

        X_scaled = scaler.transform(df)
        probs = rf_model.predict_proba(X_scaled)[0]
        classes = list(rf_model.classes_)

        pred_idx = int(np.argmax(probs))
        predicted_cause = str(classes[pred_idx])
        confidence = round(float(probs[pred_idx]), 4)

        class_probabilities = {
            str(cls): round(float(prob), 4)
            for cls, prob in sorted(zip(classes, probs), key=lambda item: item[1], reverse=True)
        }

        # Global model feature importances
        global_importances = [
            {
                "feature": col,
                "label": FEATURE_LABELS[col],
                "importance": round(float(imp), 4),
                "value": round(float(metrics[col]), 2),
            }
            for col, imp in zip(FEATURE_COLUMNS, rf_model.feature_importances_)
        ]
        global_importances.sort(key=lambda item: item["importance"], reverse=True)

        # Genuine local SHAP values for the predicted class
        raw_shap = self.explainer.shap_values(X_scaled)
        if isinstance(raw_shap, list):
            class_shap = np.asarray(raw_shap[pred_idx][0], dtype=float)
        else:
            arr = np.asarray(raw_shap, dtype=float)
            if arr.ndim == 3:
                class_shap = arr[0, :, pred_idx]
            elif arr.ndim == 2:
                class_shap = arr[0, :]
            else:
                class_shap = arr.ravel()

        shap_contributions: list[dict[str, Any]] = []
        for idx, col in enumerate(FEATURE_COLUMNS):
            shap_val = float(class_shap[idx])
            shap_contributions.append(
                {
                    "feature": col,
                    "label": FEATURE_LABELS[col],
                    "value": round(float(metrics[col]), 2),
                    "shap_value": round(shap_val, 4),
                    "abs_shap": round(abs(shap_val), 4),
                    "direction": "increases_likelihood" if shap_val >= 0 else "decreases_likelihood",
                }
            )
        shap_contributions.sort(key=lambda item: item["abs_shap"], reverse=True)

        top_drivers = [c for c in shap_contributions if c["shap_value"] > 0][:3]
        if not top_drivers:
            top_drivers = shap_contributions[:3]

        driver_text = ", ".join(
            f"{d['label']} = {d['value']} (SHAP +{d['shap_value']:.3f})"
            if d["shap_value"] >= 0
            else f"{d['label']} = {d['value']} (SHAP {d['shap_value']:.3f})"
            for d in top_drivers
        )
        explanation_summary = (
            f"Random Forest classified this incident as '{predicted_cause}' with "
            f"{confidence * 100:.1f}% confidence. Primary SHAP drivers: {driver_text}."
        )

        recommendations = get_recommendations(predicted_cause, metrics)

        return {
            "predicted_root_cause": predicted_cause,
            "confidence": confidence,
            "class_probabilities": class_probabilities,
            "important_features": global_importances,
            "shap_values": shap_contributions,
            "explanation_summary": explanation_summary,
            "recommendations": recommendations,
            "model_version": self.metadata.get("model_version", MODEL_VERSION),
        }

    def detect_anomaly(self, metrics: dict[str, float]) -> dict[str, Any]:
        """Run Isolation Forest anomaly detection across the 6 telemetry metrics."""
        self.ensure_loaded()
        assert self.anomaly_bundle is not None

        scaler = self.anomaly_bundle["scaler"]
        model = self.anomaly_bundle["model"]
        cols = self.anomaly_bundle["feature_columns"]

        df = pd.DataFrame([{col: float(metrics[col]) for col in cols}], columns=cols)
        X_scaled = scaler.transform(df)

        pred = int(model.predict(X_scaled)[0])  # -1 = anomaly, 1 = normal
        decision_score = float(model.decision_function(X_scaled)[0])

        # Normalized 0..1 anomaly score (higher = more anomalous)
        normalized_score = round(1.0 / (1.0 + math.exp(6.0 * decision_score)), 4)
        is_anomalous = pred == -1

        # Identify affected metrics from trained baseline scaler z-scores
        affected_metrics: list[dict[str, Any]] = []
        z_scores = X_scaled[0]
        for idx, col in enumerate(cols):
            z_val = float(z_scores[idx])
            if z_val >= 1.75 or (col == "error_rate" and float(metrics[col]) >= 3.0):
                affected_metrics.append(
                    {
                        "metric": col,
                        "label": FEATURE_LABELS[col],
                        "observed": round(float(metrics[col]), 2),
                        "baseline_mean": round(float(scaler.mean_[idx]), 2),
                        "z_score": round(z_val, 2),
                        "severity": "critical" if z_val >= 3.0 else "warning",
                    }
                )
        affected_metrics.sort(key=lambda item: item["z_score"], reverse=True)

        if is_anomalous:
            if normalized_score >= 0.8 or len(affected_metrics) >= 3:
                severity = "critical"
            elif normalized_score >= 0.65:
                severity = "high"
            else:
                severity = "medium"
        else:
            severity = "low"

        return {
            "status": "anomalous" if is_anomalous else "normal",
            "is_anomalous": is_anomalous,
            "anomaly_score": normalized_score,
            "raw_decision_score": round(decision_score, 4),
            "severity": severity,
            "affected_metrics": affected_metrics,
            "model_version": self.metadata.get("model_version", MODEL_VERSION),
        }

    def get_model_info(self) -> dict[str, Any]:
        self.ensure_loaded()
        return self.metadata


ml_engine = MLEngine()
