"""
FIXED prediction router.

Loads the model via mlflow.sklearn.load_model() which returns the raw
sklearn Pipeline. The Pipeline's final estimator (GradientBoostingClassifier)
supports predict_proba(), so probability scores are available.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List
import pandas as pd

router = APIRouter()

FEATURE_COLS = [
    "age", "tenure_months", "monthly_charges", "num_products",
    "has_internet", "has_phone", "contract_type", "support_tickets", "total_charges",
]


class CustomerRecord(BaseModel):
    CustomerId: str
    age: int
    tenure_months: int
    monthly_charges: float
    num_products: int
    has_internet: int
    has_phone: int
    contract_type: str
    support_tickets: int
    total_charges: float


class PredictRequest(BaseModel):
    customers: List[CustomerRecord]


@router.post("/predict")
def predict_fixed(request: PredictRequest):
    """
    Loads via mlflow.sklearn.load_model() — returns the actual sklearn Pipeline.
    predict_proba() works and probability_churn is included in every prediction.
    """
    from services.model_loader import load_sklearn_model, is_model_cached

    if not is_model_cached():
        raise HTTPException(
            status_code=503,
            detail="Model not downloaded. Call POST /api/model/download first.",
        )

    model = load_sklearn_model()
    df = pd.DataFrame([c.model_dump() for c in request.customers])
    customer_ids = df["CustomerId"]
    features = df[FEATURE_COLS]

    labels = model.predict(features)
    probas = model.predict_proba(features)   # shape: (n, 2) — works!
    prob_churn = probas[:, 1]

    predictions = [
        {
            "CustomerId": cid,
            "predicted_label": int(lbl),
            "predicted_label_text": "Churned" if lbl == 1 else "Retained",
            "probability_churn": round(float(p), 4),
            "probability_retained": round(1.0 - float(p), 4),
        }
        for cid, lbl, p in zip(customer_ids, labels, prob_churn)
    ]

    return {
        "strategy": "mlflow.sklearn.load_model()",
        "model_type": type(model).__name__,
        "model_classes": [int(c) for c in model.classes_],
        "probability_available": True,
        "predictions": predictions,
        "explanation": (
            "mlflow.sklearn.load_model() returns the sklearn Pipeline directly. "
            "GradientBoostingClassifier (the pipeline's final step) supports "
            "predict_proba(), giving calibrated P(churn) for each customer."
        ),
    }
