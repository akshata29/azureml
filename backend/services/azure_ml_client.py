"""
Singleton Azure ML MLClient, constructed from environment variables.
Uses service principal if AZURE_CLIENT_ID + AZURE_CLIENT_SECRET are set,
otherwise falls back to DefaultAzureCredential (interactive / managed identity).
"""

import os
from functools import lru_cache

from azure.ai.ml import MLClient
from azure.identity import DefaultAzureCredential, ClientSecretCredential


@lru_cache(maxsize=1)
def get_ml_client() -> MLClient:
    client_id = os.getenv("AZURE_CLIENT_ID")
    client_secret = os.getenv("AZURE_CLIENT_SECRET")
    tenant_id = os.getenv("AZURE_TENANT_ID")

    if client_id and client_secret and tenant_id:
        credential = ClientSecretCredential(tenant_id, client_id, client_secret)
    else:
        credential = DefaultAzureCredential()

    return MLClient(
        credential=credential,
        subscription_id=os.getenv("AZURE_SUBSCRIPTION_ID"),
        resource_group_name=os.getenv("AZURE_RESOURCE_GROUP"),
        workspace_name=os.getenv("AZURE_ML_WORKSPACE_NAME"),
    )
