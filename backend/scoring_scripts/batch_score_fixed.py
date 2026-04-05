"""
FIXED batch scoring script — deployed to the 'churn-deploy-fixed' deployment.

The single change that resolves the issue:

  BEFORE (broken):  mlflow.pyfunc.load_model(model_path)
  AFTER  (fixed):   mlflow.sklearn.load_model(model_path)

mlflow.sklearn.load_model() reads the 'sklearn' flavor from the MLmodel
manifest and returns the raw sklearn Pipeline.  The Pipeline's final
estimator (GradientBoostingClassifier) has predict_proba(), so probability
scores are available for every prediction.
"""

import os
import logging

import mlflow.sklearn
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

    logger.info("=== FIXED DEPLOYMENT ===")
    logger.info(f"Loading model from: {model_path}")
    logger.info("Strategy: mlflow.sklearn.load_model()  <-- the fix")

    # KEY CHANGE: load the sklearn flavor, not the pyfunc wrapper
    # Returns the actual sklearn Pipeline with full API access
    _model = mlflow.sklearn.load_model(model_path)

    logger.info(f"Loaded type: {type(_model).__name__}")
    logger.info(f"Has predict_proba: {hasattr(_model, 'predict_proba')}")
    logger.info(f"Classes: {_model.classes_.tolist()}")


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

        labels = _model.predict(features)
        probas = _model.predict_proba(features)   # shape: (n, 2)  -- works!
        prob_churn = probas[:, 1]

        result = pd.DataFrame({
            "CustomerId":         customer_ids.values,
            "predicted_label":    labels.astype(int),
            "probability_churn":  prob_churn.round(4),
            "probability_retained": (1.0 - prob_churn).round(4),
        })
        results.append(result)
        logger.info(f"Scored {len(result)} records — proba range: "
                    f"[{prob_churn.min():.3f}, {prob_churn.max():.3f}]")

    return pd.concat(results, ignore_index=True)
