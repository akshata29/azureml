"""
Step 2 - Train a sklearn Pipeline on the synthetic churn data, log it with
mlflow.sklearn, and register it in the Azure ML workspace.

WHY mlflow.sklearn.log_model matters
--------------------------------------
mlflow.sklearn.log_model() registers TWO flavors in the MLmodel manifest:

  flavors.sklearn        -> raw sklearn Pipeline  (has predict_proba)
  flavors.python_function -> PyFuncModel wrapper  (NO predict_proba)

This is the root cause of the customer issue: mlflow.pyfunc.load_model()
loads the python_function flavor and returns a PyFuncModel that does NOT
expose predict_proba().  mlflow.sklearn.load_model() loads the sklearn
flavor directly and returns the Pipeline with predict_proba() available.

Run: python setup/02_train_and_register.py
"""

import os
import pathlib
import pandas as pd
import mlflow
import mlflow.sklearn
from dotenv import load_dotenv
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.metrics import classification_report, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ROOT = pathlib.Path(__file__).parent.parent
load_dotenv(ROOT / ".env")

DATA_PATH = ROOT / "data" / "customers_train.csv"
MODEL_ARTIFACT_DIR = ROOT / "model_artifact"

NUMERIC_FEATURES = [
    "age", "tenure_months", "monthly_charges",
    "num_products", "support_tickets", "total_charges",
]
CATEGORICAL_FEATURES = ["contract_type"]
BINARY_FEATURES = ["has_internet", "has_phone"]
ALL_FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES + BINARY_FEATURES
TARGET = "churned"


def get_credential():
    from azure.identity import DefaultAzureCredential, ClientSecretCredential
    client_id = os.getenv("AZURE_CLIENT_ID")
    client_secret = os.getenv("AZURE_CLIENT_SECRET")
    tenant_id = os.getenv("AZURE_TENANT_ID")
    if client_id and client_secret and tenant_id:
        return ClientSecretCredential(tenant_id, client_id, client_secret)
    return DefaultAzureCredential()


def build_pipeline() -> Pipeline:
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERIC_FEATURES),
            ("cat", OneHotEncoder(drop="first", sparse_output=False), CATEGORICAL_FEATURES),
            ("bin", "passthrough", BINARY_FEATURES),
        ],
        remainder="drop",
    )
    clf = GradientBoostingClassifier(
        n_estimators=200,
        learning_rate=0.08,
        max_depth=4,
        subsample=0.8,
        min_samples_leaf=20,
        random_state=42,
    )
    return Pipeline([("preprocessor", preprocessor), ("classifier", clf)])


def main():
    # -------------------------------------------------------------------------
    # 1. Load data
    # -------------------------------------------------------------------------
    print(f"[>] Loading training data from {DATA_PATH}")
    df = pd.read_csv(DATA_PATH)
    X = df[ALL_FEATURES]
    y = df[TARGET]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    print(f"    Train: {len(X_train):,}  Test: {len(X_test):,}  Churn rate: {y.mean():.1%}")

    # -------------------------------------------------------------------------
    # 2. Train
    # -------------------------------------------------------------------------
    print("\n[>] Training GradientBoostingClassifier pipeline...")
    pipe = build_pipeline()
    pipe.fit(X_train, y_train)

    y_prob = pipe.predict_proba(X_test)[:, 1]
    y_pred = pipe.predict(X_test)
    auc = roc_auc_score(y_test, y_prob)
    print(f"    Test ROC-AUC: {auc:.4f}")
    print(classification_report(y_test, y_pred, target_names=["Retained", "Churned"]))

    # -------------------------------------------------------------------------
    # 3. Save model artifact locally and log with MLflow
    #    mlflow.sklearn.log_model -> registers BOTH sklearn + pyfunc flavors
    # -------------------------------------------------------------------------
    MODEL_ARTIFACT_DIR.mkdir(exist_ok=True)
    local_model_path = MODEL_ARTIFACT_DIR / "model"

    # Remove stale artifact from a previous run so mlflow can write cleanly
    if local_model_path.exists():
        import shutil
        shutil.rmtree(local_model_path)
        print(f"    Cleared previous artifact at {local_model_path}")

    mlflow.sklearn.save_model(
        sk_model=pipe,
        path=str(local_model_path),
        input_example=X_test.head(5),
    )
    print(f"\n[+] Model artifact saved -> {local_model_path}")

    # Print the MLmodel file so we can see both flavors registered
    mlmodel_path = local_model_path / "MLmodel"
    print("\n" + "=" * 60)
    print("MLmodel file — note BOTH flavors registered:")
    print("=" * 60)
    print(mlmodel_path.read_text())

    # -------------------------------------------------------------------------
    # 4. Register model in Azure ML
    # -------------------------------------------------------------------------
    model_name = os.getenv("MODEL_NAME", "customer-churn-classifier")
    subscription_id = os.getenv("AZURE_SUBSCRIPTION_ID")
    resource_group = os.getenv("AZURE_RESOURCE_GROUP")
    workspace_name = os.getenv("AZURE_ML_WORKSPACE_NAME")

    if not all([subscription_id, resource_group, workspace_name]):
        print("\n[!] Azure ML env vars not set in .env — skipping AML registration.")
        print("    The model artifact is ready at:", local_model_path)
        return

    from azure.ai.ml import MLClient

    ml_client = MLClient(
        get_credential(), subscription_id, resource_group, workspace_name
    )

    # -------------------------------------------------------------------------
    # Register via the AzureML MLflow tracking URI.
    #
    # WHY: ml_client.models.create_or_update() uploads artifacts by fetching a
    # SAS token from the workspace datastore.  Workspaces that disable key-based
    # storage authentication reject SAS tokens with:
    #   KeyBasedAuthenticationNotPermitted
    #
    # The MLflow tracking endpoint authenticates with Entra ID bearer tokens
    # the entire way, so it is not affected by that policy.
    # -------------------------------------------------------------------------
    print(f"\n[>] Fetching AzureML MLflow tracking URI for '{workspace_name}'...")
    workspace = ml_client.workspaces.get(workspace_name)
    tracking_uri = workspace.mlflow_tracking_uri
    print(f"    Tracking URI: {tracking_uri}")

    mlflow.set_tracking_uri(tracking_uri)

    print(f"\n[>] Logging model to AzureML via MLflow tracking server...")
    try:
        with mlflow.start_run(run_name=f"register-{model_name}") as run:
            mlflow.sklearn.log_model(
                sk_model=pipe,
                artifact_path="model",
                input_example=X_test.head(5),
            )
            mlflow.set_tags({
                "flavors":  "sklearn,python_function",
                "problem":  "binary-classification",
                "demo":     "predict-proba-fix",
            })
            run_id = run.info.run_id
    except Exception as e:
        if "AuthorizationFailure" in str(e) or "not authorized" in str(e).lower():
            # Get storage account from workspace for the exact fix command
            try:
                ws = ml_client.workspaces.get(workspace_name)
                storage_scope = ws.storage_account
            except Exception:
                storage_scope = (
                    f"/subscriptions/{subscription_id}/resourceGroups/{resource_group}"
                    f"/providers/Microsoft.Storage/storageAccounts/<workspace-storage-account>"
                )
            obj_id = "aac653b8-8980-44ef-8a55-b531b94538eb"
            print("\n[!] Blob upload blocked — the service principal is missing")
            print("    Storage Blob Data Contributor on the workspace storage account.")
            print("    This is required when key-based auth is disabled on the storage account.")
            print("\n    Fix with az CLI (run once, then re-run this script):\n")
            print(f"    az role assignment create \\")
            print(f"      --assignee \"{obj_id}\" \\")
            print(f"      --role \"Storage Blob Data Contributor\" \\")
            print(f"      --scope \"{storage_scope}\"")
            print("\n    Role propagation takes ~1-2 minutes after assignment.")
        else:
            raise
        return

    print(f"    Run ID: {run_id}")

    print(f"\n[>] Registering model '{model_name}' from run...")
    model_uri = f"runs:/{run_id}/model"
    registered = mlflow.register_model(
        model_uri=model_uri,
        name=model_name,
    )

    print(f"\n[+] Model registered successfully:")
    print(f"    Name:    {registered.name}")
    print(f"    Version: {registered.version}")
    print(f"\n    Update .env:")
    print(f"    MODEL_NAME={registered.name}")
    print(f"    MODEL_VERSION={registered.version}")


if __name__ == "__main__":
    main()
