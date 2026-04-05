"""
BROKEN batch scoring script — deployed to the 'churn-deploy-broken' deployment.

Exactly reproduces the customer's scenario:
  - Model loaded via mlflow.pyfunc.load_model()
  - All three predict_proba approaches attempted
  - All fail with AttributeError
  - Output contains labels only; probability_churn is null
  - The proba_error column captures the exact error for visibility
"""

import os
import logging

import mlflow
import pandas as pd

logger = logging.getLogger(__name__)

_model = None

FEATURE_COLS = [
    "age", "tenure_months", "monthly_charges", "num_products",
    "has_internet", "has_phone", "contract_type", "support_tickets", "total_charges",
]


def init():
    global _model
    model_dir = os.environ.get("AZUREML_MODEL_DIR", ".")
    model_path = os.path.join(model_dir, "model")

    logger.info("=== BROKEN DEPLOYMENT ===")
    logger.info(f"Loading model from: {model_path}")
    logger.info("Strategy: mlflow.pyfunc.load_model()")

    # This loads the python_function flavor -> returns PyFuncModel
    # PyFuncModel.predict() works but predict_proba() does NOT exist
    _model = mlflow.pyfunc.load_model(model_path)

    logger.info(f"Loaded type: {type(_model).__name__}")
    logger.info(f"Has predict_proba: {hasattr(_model, 'predict_proba')}")


def run(mini_batch):
    results = []

    for file_path in mini_batch:
        path_str = str(file_path)
        df = (
            pd.read_parquet(file_path)
            if path_str.endswith(".parquet")
            else pd.read_csv(file_path)
        )

        customer_ids = df["CustomerId"] if "CustomerId" in df.columns else pd.RangeIndex(len(df))
        features = df[[c for c in FEATURE_COLS if c in df.columns]]

        # .predict() works on PyFuncModel
        labels = _model.predict(features)

        probability_churn = [None] * len(labels)
        error_log = []

        # Attempt 1 — direct predict_proba
        try:
            probas = _model.predict_proba(features)
            probability_churn = probas[:, 1].tolist()
        except AttributeError as e:
            error_log.append(f"predict_proba(): AttributeError: {e}")

        # Attempt 2 — get_raw_model() (not a real MLflow API)
        if probability_churn[0] is None:
            try:
                probas = _model.get_raw_model().predict_proba(features)
                probability_churn = probas[:, 1].tolist()
            except AttributeError as e:
                error_log.append(f"get_raw_model().predict_proba(): AttributeError: {e}")

        # Attempt 3 — unwrap_python_model()
        if probability_churn[0] is None:
            try:
                inner = _model.unwrap_python_model()
                probas = inner.predict_proba(features)
                probability_churn = probas[:, 1].tolist()
            except AttributeError as e:
                error_log.append(f"unwrap_python_model().predict_proba(): AttributeError: {e}")

        # Attempt 4 — inspect predict() output shape/dtype for hidden probability columns
        # (customer scenario B: infer probability from predict() when predict_proba fails)
        if probability_churn[0] is None:
            try:
                raw = _model.predict(features)
                # Check if predict() returned a 2-D array or DataFrame with probability columns
                if hasattr(raw, "shape") and len(raw.shape) == 2 and raw.shape[1] >= 2:
                    probability_churn = raw[:, 1].tolist()
                    error_log.append(
                        "predict() returned 2-D array — used column 1 as probability (unreliable)"
                    )
                elif hasattr(raw, "columns"):
                    prob_cols = [c for c in raw.columns if "prob" in c.lower() or "score" in c.lower()]
                    if prob_cols:
                        probability_churn = raw[prob_cols[0]].tolist()
                        error_log.append(
                            f"predict() DataFrame had column '{prob_cols[0]}' — used as probability (unreliable)"
                        )
                    else:
                        raise ValueError(
                            f"predict() returned DataFrame with columns {list(raw.columns)} — no probability column found"
                        )
                else:
                    raise ValueError(
                        f"predict() returned 1-D {type(raw).__name__} shape={getattr(raw, 'shape', 'N/A')} — "
                        "binary labels only, no probability signal"
                    )
            except Exception as e:
                error_log.append(f"inspect predict() output: {type(e).__name__}: {e}")
                probability_churn = [None] * len(labels)

        combined_error = " | ".join(error_log) if error_log else None
        logger.warning(f"predict_proba failed: {combined_error}")

        result = pd.DataFrame({
            "CustomerId":       customer_ids.values,
            "predicted_label":  labels.astype(int),
            "probability_churn": probability_churn,
            "proba_error":      combined_error,
        })
        results.append(result)

    return pd.concat(results, ignore_index=True)
