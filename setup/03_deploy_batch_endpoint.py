"""
Step 3 - Create an Azure ML batch endpoint with two deployments:

  churn-deploy-broken  ->  batch_score_broken.py
                           Loads via mlflow.pyfunc  => predict_proba() fails
                           Output has no probability column

  churn-deploy-fixed   ->  batch_score_fixed.py
                           Loads via mlflow.sklearn => predict_proba() works
                           Output has probability_churn column

Also uploads the batch parquet file as a registered Data asset.

Run: python setup/03_deploy_batch_endpoint.py
"""

import os
import pathlib
from dotenv import load_dotenv

ROOT = pathlib.Path(__file__).parent.parent
load_dotenv(ROOT / ".env")

SCORING_SCRIPTS_DIR = ROOT / "backend" / "scoring_scripts"
DATA_PATH = ROOT / "data" / "customers_batch.parquet"


def get_credential():
    # Setup scripts run as the currently logged-in Azure CLI user,
    # not the backend service principal (SP lacks compute-write permissions).
    from azure.identity import AzureCliCredential
    return AzureCliCredential()


def ensure_compute(ml_client, compute_name="cpu-cluster"):
    from azure.ai.ml.entities import AmlCompute
    try:
        ml_client.compute.get(compute_name)
        print(f"[+] Compute '{compute_name}' already exists")
    except Exception:
        print(f"[>] Creating compute cluster '{compute_name}'...")
        ml_client.compute.begin_create_or_update(
            AmlCompute(
                name=compute_name,
                size="Standard_DS3_v2",
                min_instances=0,
                max_instances=4,
                idle_time_before_scale_down=120,
            )
        ).result()
        print(f"[+] Compute '{compute_name}' ready")
    return compute_name


def create_batch_environment(ml_client):
    from azure.ai.ml.entities import Environment

    conda_path = pathlib.Path(__file__).parent / "conda_batch.yaml"
    conda_path.write_text(
        "name: churn-batch-env\n"
        "channels:\n"
        "  - conda-forge\n"
        "  - defaults\n"
        "dependencies:\n"
        "  - python=3.11\n"
        "  - pip\n"
        "  - pip:\n"
        "    - setuptools<70\n"
        "    - mlflow==2.19.0\n"
        "    - scikit-learn==1.8.0\n"
        "    - numpy==2.4.4\n"
        "    - cloudpickle==3.1.2\n"
        "    - pandas>=2.0.0\n"
        "    - pyarrow>=10.0.0\n"
        "    - scipy>=1.10.0\n"
        "    - azureml-core~=1.61.0\n"
    )
    # NOTE: azureml-defaults is intentionally excluded — it pulls in
    # azureml-dataset-runtime which requires numpy<2.0, conflicting with
    # scikit-learn>=1.5 (which requires numpy>=1.24.1 and resolves to 2.x).
    # setuptools<70 keeps pkg_resources available (used by the batch agent).

    env = Environment(
        name="churn-batch-env",
        conda_file=str(conda_path),
        image="mcr.microsoft.com/azureml/openmpi4.1.0-ubuntu22.04",
        description="Batch scoring environment for churn predict-proba demo",
    )
    created = ml_client.environments.create_or_update(env)
    print(f"[+] Environment: {created.name}:{created.version}")
    return f"churn-batch-env@latest"


def create_deployment(
    ml_client,
    endpoint_name,
    deployment_name,
    scoring_script,
    env_ref,
    compute_name,
    model_name,
    model_version,
):
    from azure.ai.ml.entities import (
        ModelBatchDeployment,
        ModelBatchDeploymentSettings,
        BatchRetrySettings,
    )
    from azure.ai.ml.constants import BatchDeploymentOutputAction

    print(f"\n[>] Creating deployment '{deployment_name}' ({scoring_script})...")
    deployment = ModelBatchDeployment(
        name=deployment_name,
        endpoint_name=endpoint_name,
        model=f"azureml:{model_name}:{model_version}",
        compute=compute_name,
        code_path=str(SCORING_SCRIPTS_DIR),
        scoring_script=scoring_script,
        environment=env_ref,
        settings=ModelBatchDeploymentSettings(
            instance_count=1,
            max_concurrency_per_instance=2,
            mini_batch_size=100,
            output_action=BatchDeploymentOutputAction.APPEND_ROW,
            output_file_name="predictions.csv",
            retry_settings=BatchRetrySettings(max_retries=2, timeout=300),
        ),
    )
    ml_client.batch_deployments.begin_create_or_update(deployment).result()
    print(f"[+] Deployment '{deployment_name}' ready")


def upload_batch_data(ml_client):
    from azure.ai.ml.entities import Data
    from azure.ai.ml.constants import AssetTypes

    asset = ml_client.data.create_or_update(
        Data(
            path=str(DATA_PATH.parent),
            type=AssetTypes.URI_FOLDER,
            name="churn-batch-input-folder",
            description="Synthetic customer batch scoring input (100 customers)",
        )
    )
    print(f"[+] Batch data uploaded: {asset.id}")
    return asset.id


def main():
    subscription_id = os.getenv("AZURE_SUBSCRIPTION_ID")
    resource_group = os.getenv("AZURE_RESOURCE_GROUP")
    workspace_name = os.getenv("AZURE_ML_WORKSPACE_NAME")
    model_name = os.getenv("MODEL_NAME", "customer-churn-classifier")
    model_version = os.getenv("MODEL_VERSION", "1")
    endpoint_name = os.getenv("BATCH_ENDPOINT_NAME", "churn-batch-ep")
    broken_deploy = os.getenv("BATCH_DEPLOYMENT_BROKEN", "churn-deploy-broken")
    fixed_deploy = os.getenv("BATCH_DEPLOYMENT_FIXED", "churn-deploy-fixed")

    if not all([subscription_id, resource_group, workspace_name]):
        raise ValueError(
            "Set AZURE_SUBSCRIPTION_ID, AZURE_RESOURCE_GROUP, AZURE_ML_WORKSPACE_NAME in .env"
        )

    from azure.ai.ml import MLClient
    from azure.ai.ml.entities import BatchEndpoint

    ml_client = MLClient(get_credential(), subscription_id, resource_group, workspace_name)

    # 1. Compute
    compute_name = ensure_compute(ml_client)

    # 2. Environment
    env_ref = create_batch_environment(ml_client)

    # 3. Batch endpoint
    print(f"\n[>] Creating batch endpoint '{endpoint_name}'...")
    ml_client.batch_endpoints.begin_create_or_update(
        BatchEndpoint(
            name=endpoint_name,
            description="Customer churn batch endpoint — demonstrates predict_proba fix",
        )
    ).result()
    print(f"[+] Endpoint '{endpoint_name}' ready")

    # 4. Two deployments
    create_deployment(
        ml_client, endpoint_name, broken_deploy,
        "batch_score_broken.py", env_ref, compute_name, model_name, model_version,
    )
    create_deployment(
        ml_client, endpoint_name, fixed_deploy,
        "batch_score_fixed.py", env_ref, compute_name, model_name, model_version,
    )

    # 5. Set default to the fixed deployment
    endpoint = ml_client.batch_endpoints.get(endpoint_name)
    endpoint.defaults.deployment_name = fixed_deploy
    ml_client.batch_endpoints.begin_create_or_update(endpoint).result()
    print(f"\n[+] Default deployment set to: {fixed_deploy}")

    # 6. Upload batch scoring data
    data_id = upload_batch_data(ml_client)

    print("\n" + "=" * 60)
    print("Setup complete!")
    print("=" * 60)
    print(f"  Endpoint : {endpoint_name}")
    print(f"  Broken   : {broken_deploy}")
    print(f"  Fixed    : {fixed_deploy}")
    print(f"  Data ID  : {data_id}")
    print(f"\n  Add to .env:")
    print(f"  BATCH_INPUT_DATA_ID={data_id}")


if __name__ == "__main__":
    main()
