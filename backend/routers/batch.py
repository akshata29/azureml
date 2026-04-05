"""Batch endpoint submission and status polling router."""

import os
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

router = APIRouter()


class BatchSubmitRequest(BaseModel):
    deployment_name: Optional[str] = None   # None = use endpoint default deployment
    data_asset_id: Optional[str] = None     # Falls back to BATCH_INPUT_DATA_ID env var


@router.post("/submit")
def submit_batch_job(request: BatchSubmitRequest):
    """Submit a batch scoring job to the Azure ML batch endpoint."""
    from services.azure_ml_client import get_ml_client
    from azure.ai.ml import Input
    from azure.ai.ml.constants import AssetTypes

    endpoint_name = os.getenv("BATCH_ENDPOINT_NAME", "churn-batch-ep")
    data_id = request.data_asset_id or os.getenv("BATCH_INPUT_DATA_ID")

    if not data_id:
        raise HTTPException(
            status_code=422,
            detail=(
                "Provide data_asset_id in the request body "
                "or set BATCH_INPUT_DATA_ID in .env"
            ),
        )

    ml_client = get_ml_client()
    try:
        invoked = ml_client.batch_endpoints.invoke(
            endpoint_name=endpoint_name,
            deployment_name=request.deployment_name,  # None = default
            input=Input(type=AssetTypes.URI_FILE, path=data_id),
        )
        # invoke() returns a BatchJobResource (REST object) — fetch the proper
        # job entity via jobs.get() to get .status and .studio_url reliably.
        job = ml_client.jobs.get(invoked.name)
        return {
            "job_name":   job.name,
            "endpoint":   endpoint_name,
            "deployment": request.deployment_name or "default",
            "status":     job.status,
            "studio_url": getattr(job, "studio_url", None),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/status/{job_name}")
def get_job_status(job_name: str):
    """Poll the status of a running batch scoring job."""
    from services.azure_ml_client import get_ml_client

    ml_client = get_ml_client()
    try:
        job = ml_client.jobs.get(job_name)
        return {
            "job_name":   job.name,
            "status":     job.status,
            "studio_url": job.studio_url,
        }
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/output/{job_name}")
def get_job_output(job_name: str, max_rows: int = 10):
    """Download predictions.csv from a completed batch job and return parsed rows."""
    import csv
    import io as _io

    from services.azure_ml_client import get_ml_client
    from azure.identity import DefaultAzureCredential, ClientSecretCredential
    from azure.storage.blob import BlobServiceClient

    ml_client = get_ml_client()

    # 1. Find the child run that actually executed the scoring script
    children = list(ml_client.jobs.list(parent_job_name=job_name))
    if not children:
        raise HTTPException(
            status_code=404,
            detail="No child jobs found — job may still be initialising",
        )
    child_id = children[0].name

    # 2. Locate the workspace blob store
    try:
        datastore = ml_client.datastores.get("workspaceblobstore")
        storage_account = datastore.account_name
        container_name = datastore.container_name
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Could not read datastore: {e}")

    # 3. Build a blob credential (mirrors get_ml_client logic)
    client_id = os.getenv("AZURE_CLIENT_ID")
    client_secret = os.getenv("AZURE_CLIENT_SECRET")
    tenant_id = os.getenv("AZURE_TENANT_ID")
    credential = (
        ClientSecretCredential(tenant_id, client_id, client_secret)
        if client_id and client_secret and tenant_id
        else DefaultAzureCredential()
    )

    # 4. Download predictions.csv  (space-separated, last col may be quoted)
    blob_path = f"azureml/{child_id}/score/predictions.csv"
    bc = BlobServiceClient(
        f"https://{storage_account}.blob.core.windows.net",
        credential=credential,
    )
    try:
        raw = (
            bc.get_blob_client(container=container_name, blob=blob_path)
            .download_blob()
            .readall()
        )
        content = raw.decode("utf-8")
    except Exception as e:
        raise HTTPException(
            status_code=404,
            detail=f"Predictions not ready yet (job may still be writing output): {e}",
        )

    # 5. Parse rows — space-separated, last column may be a quoted error string
    lines = [ln for ln in content.strip().split("\n") if ln.strip()]
    reader = csv.reader(
        _io.StringIO("\n".join(lines[:max_rows])),
        delimiter=" ",
        quotechar='"',
        skipinitialspace=True,
    )
    rows = [row for row in reader if row]

    return {
        "job_name": job_name,
        "child_job": child_id,
        "total_rows": len(lines),
        "rows": rows,
        "sample_lines": lines[:max_rows],
    }


@router.get("/deployments")
def list_deployments():
    """List deployments registered on the configured batch endpoint."""
    from services.azure_ml_client import get_ml_client

    endpoint_name = os.getenv("BATCH_ENDPOINT_NAME", "churn-batch-ep")
    ml_client = get_ml_client()
    try:
        endpoint = ml_client.batch_endpoints.get(endpoint_name)
        deployments = list(ml_client.batch_deployments.list(endpoint_name=endpoint_name))
        return {
            "endpoint":           endpoint_name,
            "default_deployment": endpoint.defaults.deployment_name,
            "deployments": [
                {"name": d.name, "scoring_script": getattr(d, "scoring_script", None)}
                for d in deployments
            ],
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
