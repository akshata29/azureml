"""FastAPI entry point — Azure ML predict_proba demo."""

import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))

from dotenv import load_dotenv

load_dotenv(pathlib.Path(__file__).parent.parent / ".env")

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import broken, fixed, model_info, batch

app = FastAPI(
    title="AML Predict-Proba Demo",
    description=(
        "Demonstrates the pyfunc vs sklearn-flavor difference for predict_proba "
        "in Azure ML batch deployments."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(broken.router,     prefix="/api/broken",  tags=["Broken Path — pyfunc"])
app.include_router(fixed.router,      prefix="/api/fixed",   tags=["Fixed Path — sklearn"])
app.include_router(model_info.router, prefix="/api/model",   tags=["Model Info"])
app.include_router(batch.router,      prefix="/api/batch",   tags=["Batch Jobs"])


@app.get("/api/health", tags=["Health"])
def health():
    return {"status": "ok"}
