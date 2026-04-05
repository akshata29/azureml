"""
BROKEN prediction router.

Reproduces all three approaches the customer tried to get predict_proba
from a PyFuncModel loaded with mlflow.pyfunc.load_model().
All attempts fail with AttributeError and are returned in the response
so the frontend can display them clearly.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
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


def _attempt(fn, code_snippet: str) -> dict:
    try:
        result = fn()
        return {
            "code": code_snippet,
            "success": True,
            "result_type": type(result).__name__,
            "error": None,
        }
    except AttributeError as e:
        return {
            "code": code_snippet,
            "success": False,
            "result_type": None,
            "error": f"AttributeError: {e}",
        }
    except Exception as e:
        return {
            "code": code_snippet,
            "success": False,
            "result_type": None,
            "error": f"{type(e).__name__}: {e}",
        }


@router.post("/predict")
def predict_broken(request: PredictRequest):
    """
    Loads the model via mlflow.pyfunc.load_model() and attempts predict_proba
    using every approach the customer tried. All attempts fail.
    Labels are returned but probability_churn is null.
    """
    from services.model_loader import load_pyfunc_model, is_model_cached

    if not is_model_cached():
        raise HTTPException(
            status_code=503,
            detail="Model not downloaded. Call POST /api/model/download first.",
        )

    model = load_pyfunc_model()
    df = pd.DataFrame([c.model_dump() for c in request.customers])
    customer_ids = df["CustomerId"]
    features = df[FEATURE_COLS]

    # predict() works fine on PyFuncModel
    labels = model.predict(features)

    # --- Attempt 1: direct predict_proba ---
    a1 = _attempt(
        lambda: model.predict_proba(features),
        "model.predict_proba(df)",
    )

    # --- Attempt 2: get_raw_model() — not a real MLflow API ---
    a2 = _attempt(
        lambda: model.get_raw_model().predict_proba(features),
        "model.get_raw_model().predict_proba(df)",
    )

    # --- Attempt 3: unwrap_python_model() ---
    inner_attempt = _attempt(lambda: model.unwrap_python_model(), "model.unwrap_python_model()")
    if inner_attempt["success"]:
        inner = model.unwrap_python_model()
        a3 = _attempt(
            lambda: inner.predict_proba(features),
            "model.unwrap_python_model().predict_proba(df)",
        )
    else:
        a3 = inner_attempt

    # --- Attempt 4: MLflow 2.x params interface ---
    a4 = _attempt(
        lambda: model.predict(features, params={"predict_method": "predict_proba"}),
        'model.predict(df, params={"predict_method": "predict_proba"})',
    )

    predictions = [
        {
            "CustomerId": cid,
            "predicted_label": int(lbl),
            "predicted_label_text": "Churned" if lbl == 1 else "Retained",
            "probability_churn": None,
        }
        for cid, lbl in zip(customer_ids, labels)
    ]

    return {
        "strategy": "mlflow.pyfunc.load_model()",
        "model_type": type(model).__name__,
        "probability_available": False,
        "predictions": predictions,
        "attempts": [a1, a2, a3, a4],
        "explanation": (
            "PyFuncModel exposes only .predict(). "
            "predict_proba() is not part of its public API regardless "
            "of what the underlying sklearn model supports."
        ),
    }
