# AML Predict-Proba Demo — MLflow Flavor Fix for Azure ML Batch Endpoints

AML Predict-Proba Demo is a full-stack technical reference application that reproduces,
diagnoses, and fixes the `predict_proba()` AttributeError that occurs when loading an
MLflow-registered scikit-learn model via `mlflow.pyfunc.load_model()` inside Azure ML
batch endpoints. Used by Data Scientists and MLOps Engineers, the platform runs a
FastAPI backend (port 8000) and a React + Vite frontend (port 5173), backed by an
Azure ML Workspace, Azure Blob Storage, and Azure Identity. It features 2 inference
strategies (broken pyfunc vs. fixed sklearn-flavor loading), 2 batch deployment
configurations, and a side-by-side comparison UI that makes the root cause immediately
visible — all powered by a single-line code change in the scoring script.

## Overview

The core insight is that `mlflow.sklearn.log_model()` registers **two flavors** in the
`MLmodel` manifest: `python_function` (the pyfunc wrapper) and `sklearn` (the raw
Pipeline). When a batch scoring script calls `mlflow.pyfunc.load_model()`, it loads the
`python_function` flavor and receives a `PyFuncModel` object. `PyFuncModel` exposes only
`.predict()` — it deliberately hides the underlying model's full API. Calling
`.predict_proba()` raises `AttributeError` because the method simply does not exist on the
wrapper class.

The fix is to call `mlflow.sklearn.load_model()` instead, which selects the `sklearn`
flavor directly and returns the actual `sklearn.pipeline.Pipeline`. The Pipeline's final
estimator — a `GradientBoostingClassifier` — fully supports `predict_proba()`, returning
calibrated churn probabilities for every customer record. This restores the probability
column in the batch CSV output, unblocking risk scoring models and retention dashboards.

This application provides a live, interactive environment to run both strategies against
the same model and customer data, compare the results, submit real Azure ML batch jobs, and
download predictions from both the broken and fixed deployments — so the flavor difference
is never a mystery again.

### Screenshots

| Page | Screenshot |
|------|-----------|
| Predict Demo — Side-by-Side | ![Predict Demo](docs/screenshots/predict-demo.png) |
| Model Info — MLmodel Flavors | ![Model Info](docs/screenshots/model-info.png) |
| Batch Jobs — Submit + Output | ![Batch Jobs](docs/screenshots/batch-jobs.png) |
| Architecture Page | ![Architecture](docs/screenshots/architecture.png) |
| Workflow Page | ![Workflow](docs/screenshots/workflow.png) |
| Demo Playbook | ![Demo Playbook](docs/screenshots/demo-playbook.png) |
| Model Strategy Registry | ![Registry](docs/screenshots/registry.png) |

## Business Requirements and Value

### The Problem

| Old World | AML Predict-Proba Demo World |
|-----------|------------------------------|
| Data scientists spend days debugging `AttributeError` from `predict_proba()` | Root cause is immediately visible: pyfunc flavor strips the sklearn API |
| No clear documentation on why `.predict_proba()` fails on `PyFuncModel` | Interactive side-by-side comparison shows exactly where the call fails and why |
| Teams try multiple undocumented workarounds (`get_raw_model`, `unwrap_python_model`) | All three common workarounds are demonstrated and explained in one screen |
| Batch CSV output has null `probability_churn` column — silently wrong | Fixed deployment outputs calibrated `probability_churn` for every row |
| Root cause is buried in MLflow internals, hard to reproduce for support tickets | Fully reproducible demo with synthetic data, real AML batch endpoint, real MLmodel |
| Fixing the issue requires understanding two separate MLflow APIs | Single-line change: swap `pyfunc.load_model` for `sklearn.load_model` |
| New team members ramping up on Azure ML batch endpoints have no reference app | Complete setup scripts + scoring scripts + FastAPI + React frontend as a learning unit |

### The Value

- **Root Cause in < 5 Minutes**: The side-by-side comparison panel shows `predict_proba()` failing on three separate code paths versus succeeding with the one-line fix — no hours of log-digging required.
- **Zero Extra Cloud Spend**: The fix is a code change in the scoring script. No new compute, no new models, no new endpoints are required.
- **100% Probability Fill Rate**: After applying `mlflow.sklearn.load_model()`, every row in the batch output CSV contains a valid `probability_churn` value (was 0% before the fix).
- **Reusable Reference Architecture**: The two scoring scripts (`batch_score_broken.py`, `batch_score_fixed.py`) serve as canonical templates for any team deploying sklearn models to AML batch endpoints.
- **Faster Onboarding**: New hires run through the complete setup in < 30 minutes and understand the MLflow flavor architecture before writing their first scoring script.
- **Support Ticket Closure**: The demo provides a reproducible test case that can be shared with Microsoft Support or used to train CSP/partner teams on this common pattern.

### Ideal Customer Profile

**Data Science Teams at Enterprise Telco, Financial Services, or Retail companies**
using Azure ML for customer analytics (churn, LTV, propensity). Team size: 5–25 data
scientists, 2–5 ML platform engineers. They've adopted Azure ML batch endpoints for
weekly/daily scoring runs and are encountering the pyfunc flavor limitation for the first
time. The buyer is typically a Data Science Lead or ML Platform Architect who needs a
clear, demonstrable root cause and a proven fix to unblock their team and prevent the
same mistake on future model deployments. They benefit most from the full-stack reference
architecture (training script → model registration → batch deployment → scoring output)
that can be adapted directly to their own pipelines.

## Technical Components

### Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│                  React + Vite Frontend  (port 5173)                │
│   Predict Demo Tab | Model Info Tab | Batch Jobs Tab               │
│   + Architecture | Workflow | Demo Playbook | Model Registry       │
└──────────────────────────────┬─────────────────────────────────────┘
                               │  HTTP /api/*  (Vite proxy → :8000)
┌──────────────────────────────┴─────────────────────────────────────┐
│                  FastAPI Backend  (port 8000)                       │
│  /api/health  /api/broken/*  /api/fixed/*  /api/model/*            │
│  /api/batch/*                                                       │
└────────┬────────────────┬─────────────────┬────────────────────────┘
         │                │                 │
   PyFuncModel      sklearn Pipeline    MLClient (AML SDK)
   mlflow.pyfunc    mlflow.sklearn      azure-ai-ml 1.14
         │                │                 │
         └────────┬───────┘          ┌──────┴──────────────────────┐
                  │                  │    Azure ML Workspace        │
           ┌──────┴──────┐           │    (Model Registry +        │
           │ model_cache/│           │     Batch Endpoint +        │
           │ (local fs)  │           │     Compute Cluster)        │
           └─────────────┘           └──────┬──────────────────────┘
                                            │
                                     ┌──────┴──────────────────────┐
                                     │   Azure Blob Storage         │
                                     │   (workspaceblobstore)       │
                                     │   batch input + output CSV   │
                                     └─────────────────────────────┘
```

### Modules

| Module | Services | Workflow | Key Capability |
|--------|----------|----------|----------------|
| Predict Demo | Broken Router (`/api/broken`), Fixed Router (`/api/fixed`), Model Loader | Local Inference | Side-by-side `predict_proba`  failure vs. success with the same model + data |
| Model Info | Model Info Router (`/api/model`), AML Client | Model Download | Download registered MLflow model, inspect `MLmodel` YAML, visualize flavor metadata |
| Batch Jobs | Batch Router (`/api/batch`), AML Client, Blob Storage | Batch Scoring | Submit jobs to both deployments, poll status, download `predictions.csv` and compare outputs |
| Architecture | ArchitecturePage (frontend) | — | Interactive system architecture with data-flow details for each component |
| Workflow | WorkflowPage (frontend) | — | Visual flow diagrams for Local Inference and Batch Scoring workflows |
| Demo Playbook | DemoPage (frontend) | — | Guided end-to-end walkthrough with persona, steps, and business context |
| Registry | SettingsPage (frontend) | — | Read-only model strategy registry showing scoring scripts and loading metadata |

### Agents

This application does not use AI conversation agents. It uses two **model inference strategies** (analogous roles):

| Strategy | Flavor | Returns | `predict_proba` | Role |
|----------|--------|---------|-----------------|------|
| PyFunc Strategy (Broken) | `python_function` | `PyFuncModel` | ✗ AttributeError | Reproduces the customer bug for diagnosis |
| SKLearn Strategy (Fixed) | `sklearn` | `sklearn.Pipeline` | ✓ shape `(n, 2)` | Demonstrates the one-line fix that restores probability output |

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18.3, Vite 5.4, plain CSS (index.css) |
| Backend | FastAPI 0.110, Uvicorn (standard), Python 3.11 |
| ML Framework | MLflow 2.11+ (< 3.0), scikit-learn 1.4+ |
| Model | sklearn `Pipeline`: `ColumnTransformer` + `GradientBoostingClassifier` |
| ML Platform | Azure ML (`azure-ai-ml` 1.14, `azureml-mlflow` 1.60) |
| Batch Scoring | Azure ML Batch Endpoints, custom scoring scripts |
| Auth | `azure-identity` 1.15 — `DefaultAzureCredential` / `ClientSecretCredential` |
| Output Storage | Azure Blob Storage (`azure-storage-blob` 12+, `workspaceblobstore`) |
| Data | `pandas` 2.2, `numpy` 1.26, `pyarrow` 15, `pyyaml` 6 |
| Infra | Azure ML Compute `Standard_DS3_v2`, auto-scale 0–4 nodes |

### Human-in-the-Loop Gates

This application has **no automated Human-in-the-Loop gates** — it is a developer
diagnostic tool, not a decision-support system. Human review is implicit: the
Data Scientist examines the side-by-side output (null probabilities vs. populated
probabilities), confirms the root cause in the Model Info tab, and then applies the
fix to their production scoring script manually. The batch job submission and status
polling loop is also fully manual — the user clicks Submit and Refresh, rather than
an automated polling loop, so they can observe the Azure ML job lifecycle in real time.

## Why This Architecture

**FastAPI over Flask/Django**: FastAPI was chosen because its Pydantic-based request
validation cleanly mirrors the `CustomerRecord` schema, and its automatic OpenAPI docs
at `/docs` allow solution engineers to exercise every endpoint without the frontend.
The async-capable ASGI server (Uvicorn) means batch status polling and model downloads
do not block the event loop even for large model artifacts.

**Two separate routers instead of a feature-flag**: The broken and fixed prediction
paths are implemented as completely separate FastAPI routers (`routers/broken.py`,
`routers/fixed.py`) rather than a single router with a mode toggle. This separation
makes it impossible to accidentally mix loading strategies, makes the code readable as
two independent demonstration units, and means the scoring scripts deployed to Azure ML
(`batch_score_broken.py`, `batch_score_fixed.py`) are exact mirrors of the API handlers.

**MLflow multi-flavor model registration**: The model is logged with
`mlflow.sklearn.log_model()` which writes both the `sklearn` and `python_function`
flavors into the same `MLmodel` manifest. An alternative would be to log two separate
model versions — but that would require managing versions and prevents demonstrating that
**both behaviors come from identically registered model artifacts**. The flavor mismatch
is the point; keeping one model but two load paths is the most direct proof.

**Local model cache over re-downloading on each request**: The model artifact
(MLmodel manifest + `model.pkl` pickle) is downloaded once to `model_cache/` and reused
across all requests via an in-process module-level variable. An Azure ML model download
takes 10–30 seconds even for small models; caching it in-process reduces per-request
latency to < 50 ms for the local prediction endpoints. A Redis or database cache would
add deploy complexity for what is fundamentally a single-instance demo server.

**`DefaultAzureCredential` chain over hard-coded secrets**: `ClientSecretCredential`
is used only when all three env vars (`AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`,
`AZURE_TENANT_ID`) are present — otherwise `DefaultAzureCredential` tries the Azure CLI
token, environment variables, managed identity, and Visual Studio credentials in sequence.
This makes the app work identically for a developer running `az login` on their laptop,
a GitHub Actions CI run with a service principal, and an Azure VM with managed identity.

## Step-by-Step Setup

### 1. Prerequisites

- Azure subscription with an active Azure ML Workspace (Contributor role required)
- Python 3.11 (match the `conda_batch.yaml` environment version)
- Node.js 18+ and `npm` for the Vite frontend
- Azure CLI installed and updated (`az --version >= 2.55`)
- `az ml` extension installed: `az extension add -n ml`
- Git to clone this repository

### 2. Configure Credentials

```bash
cp .env.example .env
# Edit .env with your credentials
```

Key variables:
```
AZURE_TENANT_ID=            # Your Azure Active Directory tenant GUID
AZURE_SUBSCRIPTION_ID=      # Subscription containing the AML workspace
AZURE_CLIENT_ID=            # Optional: Service principal app ID (leave blank for interactive login)
AZURE_CLIENT_SECRET=        # Optional: Service principal secret (leave blank for interactive login)
AZURE_RESOURCE_GROUP=       # Resource group containing the AML workspace
AZURE_ML_WORKSPACE_NAME=    # Name of the Azure ML workspace
MODEL_NAME=customer-churn-classifier   # Registered model name (set by setup step 2)
MODEL_VERSION=1                        # Registered model version
BATCH_ENDPOINT_NAME=churn-batch-ep     # Batch endpoint name (set by setup step 3)
BATCH_DEPLOYMENT_BROKEN=churn-deploy-broken   # Broken pyfunc deployment name
BATCH_DEPLOYMENT_FIXED=churn-deploy-fixed     # Fixed sklearn deployment name
BATCH_INPUT_DATA_ID=                   # Data asset URI (printed by setup step 3)
BACKEND_HOST=0.0.0.0                   # Host for uvicorn to bind to
BACKEND_PORT=8000                      # Port the FastAPI server listens on
VITE_API_BASE_URL=http://localhost:8000  # API base URL used by Vite frontend
```

### 3. Provision Azure Resources

```bash
# 1. Create resource group (if not exists)
az group create --name my-resource-group --location eastus

# 2. Create Azure ML workspace
az ml workspace create \
  --name my-aml-workspace \
  --resource-group my-resource-group \
  --location eastus

# 3. Generate synthetic training + batch data
python setup/01_generate_data.py

# 4. Train the GradientBoostingClassifier pipeline and register in AML
#    (requires az login or service principal in .env)
python setup/02_train_and_register.py

# 5. Create batch endpoint, both deployments, and upload data asset
python setup/03_deploy_batch_endpoint.py
# Note the BATCH_INPUT_DATA_ID value printed at the end — add it to .env
```

Resource details:
- Azure ML Workspace: Standard tier, East US
- Compute cluster: `cpu-cluster`, `Standard_DS3_v2`, min 0 nodes, max 4 nodes
- Registered model: `customer-churn-classifier` v1 (MLflow sklearn flavor)
- Batch endpoint: `churn-batch-ep` with two deployments

### 4. Backend Setup

```bat
python -m venv .venv
.venv\Scripts\activate.bat
pip install -r backend\requirements.txt
```

### 5. Start Services

Run each in a separate terminal:

```bat
run_backend.bat
```

```bat
run_frontend.bat
```

### 6. Run the Demo

Open `http://localhost:5173` in your browser. You will see the status bar — the backend
connection dot should turn green. Click **"⬇ Download Model from AML"** in the status
bar to pull the registered model to your local `model_cache/`. Once the cache dot turns
green, click **"📋 Load 5 Sample Customers"** in the Predict Demo tab, then click
**"▶ Run (Broken Path)"** and **"▶ Run (Fixed Path)"** to see the side-by-side result.

For a guided tour, navigate to **Demo Playbook** (`/demo`) and follow the Priya Nair
scenario — it walks through every feature in the app with business and technical context.

### 7. Verify Health

```bash
curl http://localhost:8000/api/health
```

Expected response:
```json
{"status": "ok"}
```

Full model info check:
```bash
curl http://localhost:8000/api/model/info
```

Expected response (after model download):
```json
{
  "model_name": "customer-churn-classifier",
  "model_version": "1",
  "cached": true,
  "flavors": ["sklearn", "python_function"]
}
```
