"""Model info router — download, inspect, sample input."""

import os
from fastapi import APIRouter, HTTPException

router = APIRouter()


@router.get("/info")
def get_model_info():
    """Return cache status, MLmodel YAML contents, and registered flavors."""
    from services.model_loader import is_model_cached, get_mlmodel_contents, _model_dir

    cached = is_model_cached()
    mlmodel = get_mlmodel_contents() if cached else {}
    return {
        "model_name":    os.getenv("MODEL_NAME", "customer-churn-classifier"),
        "model_version": os.getenv("MODEL_VERSION", "1"),
        "cached":        cached,
        "cache_path":    str(_model_dir()) if cached else None,
        "mlmodel":       mlmodel,
        "flavors":       list(mlmodel.get("flavors", {}).keys()) if mlmodel else [],
    }


@router.post("/download")
def download_model():
    """Download the registered model from Azure ML to the local model cache."""
    from services.model_loader import download_model as _dl, get_mlmodel_contents

    try:
        result = _dl()
        return {**result, "mlmodel": get_mlmodel_contents()}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/config")
def get_config():
    """Return non-sensitive configuration values for the frontend."""
    return {
        "model_name":               os.getenv("MODEL_NAME"),
        "model_version":            os.getenv("MODEL_VERSION"),
        "batch_endpoint_name":      os.getenv("BATCH_ENDPOINT_NAME"),
        "batch_deployment_broken":  os.getenv("BATCH_DEPLOYMENT_BROKEN"),
        "batch_deployment_fixed":   os.getenv("BATCH_DEPLOYMENT_FIXED"),
        "batch_input_data_id":      os.getenv("BATCH_INPUT_DATA_ID"),
    }


@router.get("/sample-input")
def get_sample_input():
    """Return representative customer records for quick UI testing."""
    return {
        "customers": [
            {
                "CustomerId": "C00042",
                "age": 34,
                "tenure_months": 6,
                "monthly_charges": 89.50,
                "num_products": 2,
                "has_internet": 1,
                "has_phone": 1,
                "contract_type": "Month-to-Month",
                "support_tickets": 5,
                "total_charges": 537.0,
            },
            {
                "CustomerId": "C00107",
                "age": 55,
                "tenure_months": 48,
                "monthly_charges": 45.00,
                "num_products": 3,
                "has_internet": 1,
                "has_phone": 0,
                "contract_type": "Two Year",
                "support_tickets": 1,
                "total_charges": 2160.0,
            },
            {
                "CustomerId": "C00215",
                "age": 28,
                "tenure_months": 3,
                "monthly_charges": 110.00,
                "num_products": 1,
                "has_internet": 1,
                "has_phone": 1,
                "contract_type": "Month-to-Month",
                "support_tickets": 8,
                "total_charges": 330.0,
            },
            {
                "CustomerId": "C00388",
                "age": 62,
                "tenure_months": 72,
                "monthly_charges": 35.00,
                "num_products": 4,
                "has_internet": 0,
                "has_phone": 1,
                "contract_type": "Two Year",
                "support_tickets": 0,
                "total_charges": 2520.0,
            },
            {
                "CustomerId": "C00501",
                "age": 23,
                "tenure_months": 2,
                "monthly_charges": 95.00,
                "num_products": 1,
                "has_internet": 1,
                "has_phone": 0,
                "contract_type": "Month-to-Month",
                "support_tickets": 7,
                "total_charges": 190.0,
            },
        ]
    }
