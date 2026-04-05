"""
Model loading service — the heart of the demo.

Two loading strategies that accept the same model files but produce
completely different objects with different capabilities:

  BROKEN: mlflow.pyfunc.load_model()
          Returns PyFuncModel — public API is only .predict()
          predict_proba() raises AttributeError

  FIXED:  mlflow.sklearn.load_model()
          Returns the raw sklearn Pipeline
          predict_proba() works because GradientBoostingClassifier supports it
"""

import os
import pathlib

import mlflow.pyfunc
import mlflow.sklearn
import yaml

MODEL_CACHE_DIR = (
    pathlib.Path(__file__).parent.parent.parent / "model_cache"
)

# In-process cache so we don't reload on every request
_pyfunc_model = None
_sklearn_model = None


def _model_dir() -> pathlib.Path:
    name = os.getenv("MODEL_NAME", "customer-churn-classifier")
    # ml_client.models.download(download_path=P) creates P/{name}/model/
    # Our download_path = MODEL_CACHE_DIR / name, so actual path is:
    return MODEL_CACHE_DIR / name / name / "model"


def is_model_cached() -> bool:
    p = _model_dir()
    return p.exists() and (p / "MLmodel").exists()


def get_mlmodel_contents() -> dict:
    mlmodel_file = _model_dir() / "MLmodel"
    if not mlmodel_file.exists():
        return {}
    with open(mlmodel_file) as f:
        return yaml.safe_load(f)


def download_model() -> dict:
    """Download the registered MLflow model from Azure ML to the local cache."""
    from services.azure_ml_client import get_ml_client

    name = os.getenv("MODEL_NAME", "customer-churn-classifier")
    version = os.getenv("MODEL_VERSION", "1")
    # SDK will create {download_path}/{name}/model/ — so use MODEL_CACHE_DIR/name as download_path
    download_path = MODEL_CACHE_DIR / name

    if is_model_cached():
        return {"status": "already_cached", "path": str(_model_dir())}

    download_path.mkdir(parents=True, exist_ok=True)
    ml_client = get_ml_client()
    ml_client.models.download(
        name=name,
        version=version,
        download_path=str(download_path),
    )
    return {"status": "downloaded", "path": str(_model_dir())}


def load_pyfunc_model():
    """
    BROKEN PATH: returns PyFuncModel.
    Only .predict() is available on this object.
    """
    global _pyfunc_model
    if _pyfunc_model is None:
        _pyfunc_model = mlflow.pyfunc.load_model(str(_model_dir()))
    return _pyfunc_model


def load_sklearn_model():
    """
    FIXED PATH: returns the raw sklearn Pipeline.
    Full sklearn API including .predict_proba() is available.
    """
    global _sklearn_model
    if _sklearn_model is None:
        _sklearn_model = mlflow.sklearn.load_model(str(_model_dir()))
    return _sklearn_model
