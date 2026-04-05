import { useState } from 'react'
import {
  Server, Zap, Database, Shield, Box, GitBranch,
  Cpu, Network, HardDrive, CloudCog, X, ChevronRight, Globe, Layers,
} from 'lucide-react'

// ── Types ──────────────────────────────────────────────────────────────────────
type CardType =
  | 'service'
  | 'orchestration'
  | 'agent'
  | 'store'
  | 'ai-platform'
  | 'auth'

interface ArchDetail {
  badge: string
  description: string
  dataFlow: string[]
  keyFacts: string[]
  designDecision?: string
  files: string[]
  technology: string[]
}

interface ArchItem {
  id: string
  label: string
  sublabel: string
  type: CardType
  icon: React.ElementType
  bingGrounded?: boolean
  humanGate?: boolean
  detail: ArchDetail
}

// ── Colour map ─────────────────────────────────────────────────────────────────
const CARD_STYLE: Record<CardType, { card: string; icon: string; text: string; sub: string; dot: string }> = {
  service:       { card: 'bg-blue-950/50 border-blue-500/40',     icon: 'text-blue-400',   text: 'text-blue-100',   sub: 'text-blue-400/70',   dot: 'bg-blue-400' },
  orchestration: { card: 'bg-violet-950/50 border-violet-500/40', icon: 'text-violet-400', text: 'text-violet-100', sub: 'text-violet-400/70', dot: 'bg-violet-400' },
  agent:         { card: 'bg-purple-950/40 border-purple-500/30', icon: 'text-purple-400', text: 'text-purple-100', sub: 'text-purple-400/70', dot: 'bg-purple-400' },
  store:         { card: 'bg-sky-950/50 border-sky-500/40',       icon: 'text-sky-400',    text: 'text-sky-100',    sub: 'text-sky-400/70',    dot: 'bg-sky-400' },
  'ai-platform': { card: 'bg-violet-950/50 border-violet-500/40', icon: 'text-violet-400', text: 'text-violet-100', sub: 'text-violet-400/70', dot: 'bg-violet-400' },
  auth:          { card: 'bg-orange-950/50 border-orange-500/40', icon: 'text-orange-400', text: 'text-orange-100', sub: 'text-orange-400/70', dot: 'bg-orange-400' },
}

// ── Data ───────────────────────────────────────────────────────────────────────
const ORCHESTRATION_ITEMS: ArchItem[] = [
  {
    id: 'modelLoader',
    label: 'Model Loader Service',
    sublabel: 'Two-flavor loading strategies',
    type: 'orchestration',
    icon: Layers,
    detail: {
      badge: 'Core Service',
      description:
        'Central service that implements both model loading strategies: pyfunc (broken) and sklearn (fixed). ' +
        'Uses module-level caching so the model is loaded at most once per server process. ' +
        'Both strategies read the same model artifact directory but return completely different Python objects.',
      dataFlow: [
        '1. Check if model directory exists at model_cache/{MODEL_NAME}/{MODEL_NAME}/model/',
        '2. If not cached, call azure_ml_client.download_model() to pull from AML Model Registry',
        '3. Read MLmodel YAML to discover registered flavors (sklearn + python_function)',
        '4. Broken path: mlflow.pyfunc.load_model() → returns PyFuncModel (no predict_proba)',
        '5. Fixed path: mlflow.sklearn.load_model() → returns sklearn Pipeline (has predict_proba)',
        '6. Store loaded model in module-level global (_pyfunc_model / _sklearn_model)',
        '7. Subsequent calls return the cached object without reloading from disk',
      ],
      keyFacts: [
        'Both loaders point to the same model_cache/ directory',
        'PyFuncModel wraps the sklearn Pipeline but hides the sklearn API',
        'sklearn Pipeline exposes full sklearn API including predict_proba()',
        'Model cache path: model_cache/{name}/{name}/model/',
        'In-process cache avoids repeated disk I/O (model.pkl can be > 50 MB)',
        'is_model_cached() checks for MLmodel file existence before loading',
        'yaml.safe_load() used to read MLmodel manifest for flavor inspection',
      ],
      designDecision:
        'Separate loader functions (load_pyfunc_model / load_sklearn_model) rather than a unified function with a mode flag — this makes it impossible to accidentally cross the loading strategies and mirrors the exact code a customer would write in their scoring script.',
      files: [
        'backend/services/model_loader.py',
        'backend/scoring_scripts/batch_score_broken.py',
        'backend/scoring_scripts/batch_score_fixed.py',
      ],
      technology: ['mlflow 2.11+', 'mlflow.pyfunc', 'mlflow.sklearn', 'pyyaml', 'pathlib'],
    },
  },
]

const INFERENCE_ITEMS: ArchItem[] = [
  {
    id: 'strategyPyfunc',
    label: 'PyFunc Strategy',
    sublabel: 'mlflow.pyfunc.load_model() · broken',
    type: 'agent',
    icon: Zap,
    detail: {
      badge: 'Inference Strategy',
      description:
        'Loads the model using the python_function flavor, which returns a PyFuncModel wrapper object. ' +
        'PyFuncModel exposes only .predict() — it deliberately encapsulates and hides the underlying sklearn API. ' +
        'All three predict_proba() access attempts raise AttributeError.',
      dataFlow: [
        '1. Receive POST /api/broken/predict with CustomerRecord[] payload',
        '2. Validate request with Pydantic; convert to pandas DataFrame',
        '3. Call model_loader.load_pyfunc_model() → PyFuncModel (python_function flavor)',
        '4. Call model.predict(features) → array of 0/1 labels (succeeds)',
        '5. Attempt 1: model.predict_proba(features) → AttributeError',
        '6. Attempt 2: model.get_raw_model().predict_proba() → AttributeError',
        '7. Attempt 3: model.unwrap_python_model().predict_proba() → AttributeError',
        '8. Return predictions with null probability_churn and all three error messages',
      ],
      keyFacts: [
        'Returns PyFuncModel — the python_function flavor wrapper class',
        'type(model).__name__ == "PyFuncModel"',
        'hasattr(model, "predict_proba") == False',
        'model.predict() works — PyFuncModel delegates to sklearn.predict() internally',
        'Attempt 2 fails: get_raw_model() is not a real MLflow API method',
        'Attempt 3 fails: NativeModelWrapper wraps a sklearn model but also hides predict_proba',
        'This is the exact scenario that triggered real customer support tickets',
      ],
      designDecision:
        'Three failed attempts are all demonstrated in a single request so users can see definitively that there is no workaround within the pyfunc flavor — the fix must be to change the load function, not to find a deeper access path.',
      files: [
        'backend/routers/broken.py',
        'backend/services/model_loader.py',
        'backend/scoring_scripts/batch_score_broken.py',
      ],
      technology: ['mlflow.pyfunc', 'PyFuncModel', 'FastAPI', 'pydantic', 'pandas'],
    },
  },
  {
    id: 'strategySklearn',
    label: 'SKLearn Strategy',
    sublabel: 'mlflow.sklearn.load_model() · fixed',
    type: 'agent',
    icon: GitBranch,
    detail: {
      badge: 'Inference Strategy',
      description:
        'Loads the model using the sklearn flavor, which returns the raw sklearn Pipeline. ' +
        'The Pipeline\'s final estimator is a GradientBoostingClassifier that natively supports predict_proba(). ' +
        'This is the one-line fix that restores full probability output for every customer record.',
      dataFlow: [
        '1. Receive POST /api/fixed/predict with CustomerRecord[] payload',
        '2. Validate request with Pydantic; convert to pandas DataFrame',
        '3. Call model_loader.load_sklearn_model() → sklearn Pipeline (sklearn flavor)',
        '4. Call model.predict(features) → array of 0/1 labels',
        '5. Call model.predict_proba(features) → ndarray shape (n, 2)',
        '6. Extract prob_churn = probas[:, 1] — column for class 1 (churned)',
        '7. Round probabilities to 4 decimal places',
        '8. Return predictions with probability_churn and probability_retained for every row',
      ],
      keyFacts: [
        'Returns sklearn Pipeline — type(model).__name__ == "Pipeline"',
        'hasattr(model, "predict_proba") == True',
        'model.classes_ == [0, 1] — binary churn classification',
        'predict_proba() output shape: (n_samples, 2)',
        'Column 0: P(retained=0), Column 1: P(churned=1)',
        'Pipeline steps: ColumnTransformer (preprocessor) + GradientBoostingClassifier',
        'GBM trained with 200 estimators, lr=0.08, max_depth=4',
      ],
      designDecision:
        'mlflow.sklearn.load_model() selects the sklearn entry in the MLmodel flavors dict. This is a documented, stable MLflow API — not a workaround. The fix is to know which flavor to request, not to modify the model itself.',
      files: [
        'backend/routers/fixed.py',
        'backend/services/model_loader.py',
        'backend/scoring_scripts/batch_score_fixed.py',
      ],
      technology: ['mlflow.sklearn', 'sklearn.pipeline.Pipeline', 'GradientBoostingClassifier', 'FastAPI', 'pydantic'],
    },
  },
]

const CLOUD_ITEMS: ArchItem[] = [
  {
    id: 'amlWorkspace',
    label: 'Azure ML Workspace',
    sublabel: 'azure-ai-ml 1.14 · Model Registry + Batch Endpoint',
    type: 'ai-platform',
    icon: CloudCog,
    detail: {
      badge: 'AI Platform',
      description:
        'The Azure ML Workspace is the central management plane for the demo: it hosts the registered MLflow model, ' +
        'the batch endpoint with two deployments, and the cpu-cluster compute. ' +
        'The MLClient singleton (azure-ai-ml SDK) connects to the workspace using DefaultAzureCredential or a service principal.',
      dataFlow: [
        '1. backend/services/azure_ml_client.py builds MLClient with credential + workspace coords from env vars',
        '2. POST /api/model/download → ml_client.models.download() pulls model artifact to model_cache/',
        '3. GET /api/model/info → reads model_cache/MLmodel YAML to list flavors',
        '4. POST /api/batch/submit → ml_client.batch_endpoints.invoke() with URI_FILE input',
        '5. GET /api/batch/status/{job} → ml_client.jobs.get() polls BatchJobResource',
        '6. GET /api/batch/deployments → ml_client.batch_deployments.list() shows both deployments',
        '7. GET /api/batch/output → finds child job, reads predictions.csv from Blob Storage',
      ],
      keyFacts: [
        'Workspace connection: subscription + resource_group + workspace_name from .env',
        'MLClient singleton cached with @lru_cache(maxsize=1)',
        'Supports both service principal and DefaultAzureCredential (CLI login)',
        'Registered model: customer-churn-classifier (MLflow sklearn flavor)',
        'Batch endpoint: churn-batch-ep with churn-deploy-broken + churn-deploy-fixed',
        'Compute: cpu-cluster, Standard_DS3_v2, auto-scale 0–4 nodes',
        'Batch output written to workspaceblobstore container',
      ],
      designDecision:
        'Azure ML was chosen over a standalone MLflow tracking server because the batch endpoint infrastructure (managed compute, job queuing, Blob output) is the specific environment where the pyfunc bug manifests — running locally or on a plain server would not reproduce the issue.',
      files: [
        'backend/services/azure_ml_client.py',
        'backend/routers/batch.py',
        'backend/routers/model_info.py',
        'backend/services/model_loader.py',
        'setup/03_deploy_batch_endpoint.py',
      ],
      technology: ['azure-ai-ml 1.14', 'azureml-mlflow 1.60', 'MLClient', 'BatchEndpoint', 'BatchDeployment'],
    },
  },
  {
    id: 'blobStorage',
    label: 'Azure Blob Storage',
    sublabel: 'workspaceblobstore · predictions.csv output',
    type: 'store',
    icon: Database,
    detail: {
      badge: 'Data Store',
      description:
        'The workspace blob store (workspaceblobstore) is the default Azure ML output storage. ' +
        'After a batch job completes, Azure ML writes predictions.csv to ' +
        'azureml/{child_job_id}/score/predictions.csv inside the container. ' +
        'The backend downloads this file on demand via azure-storage-blob SDK using the same credential as the ML client.',
      dataFlow: [
        '1. Batch job writes predictions.csv to workspaceblobstore container',
        '2. GET /api/batch/output → ml_client.jobs.list(parent_job_name) finds the child job ID',
        '3. ml_client.datastores.get("workspaceblobstore") reads account name + container name',
        '4. Build BlobServiceClient with DefaultAzureCredential or ClientSecretCredential',
        '5. Download blob: azureml/{child_id}/score/predictions.csv',
        '6. Parse space-separated CSV with csv.reader (last column may be quoted error string)',
        '7. Return parsed rows as JSON to the frontend for display',
      ],
      keyFacts: [
        'Blob path pattern: azureml/{child_job_id}/score/predictions.csv',
        'File format: space-separated CSV, possibly with quoted last column',
        'Direct blob download requires StorageBlobDataReader role',
        'Credential: mirrors azure_ml_client (SP if env vars set, else DefaultAzureCredential)',
        'Broken output: predicted_label column + null/empty probability_churn',
        'Fixed output: predicted_label + probability_churn (0.0000–1.0000) + probability_retained',
        'max_rows parameter (default 10) limits rows returned to frontend',
      ],
      files: [
        'backend/routers/batch.py',
        'backend/services/azure_ml_client.py',
      ],
      technology: ['azure-storage-blob 12+', 'BlobServiceClient', 'csv.reader', 'azure-identity'],
    },
  },
  {
    id: 'localCache',
    label: 'Local Model Cache',
    sublabel: 'model_cache/ · MLflow model artifact',
    type: 'store',
    icon: HardDrive,
    detail: {
      badge: 'Data Store',
      description:
        'The local filesystem cache stores the downloaded MLflow model artifact so it does not need to be re-downloaded ' +
        'from Azure ML on every server start. The cache directory is model_cache/{MODEL_NAME}/{MODEL_NAME}/model/ ' +
        'and presence of the MLmodel file determines whether the model is considered cached.',
      dataFlow: [
        '1. is_model_cached() checks for model_cache/{name}/{name}/model/MLmodel',
        '2. If cached, load_pyfunc_model() / load_sklearn_model() read direct from disk',
        '3. If not cached, POST /api/model/download triggers ml_client.models.download()',
        '4. SDK creates model_cache/{name}/ directory and writes model files',
        '5. MLmodel YAML parsed by get_mlmodel_contents() to extract flavor entries',
        '6. Model object stored in module-level global after first load',
        '7. Subsequent requests use the in-memory object, not the disk',
      ],
      keyFacts: [
        'Cache root: {repo_root}/model_cache/',
        'Effective model path: model_cache/{name}/{name}/model/',
        'MLmodel YAML contains flavors, sklearn_version, pickled_model path',
        'model.pkl is the serialised sklearn Pipeline (cloudpickle format)',
        'Cache is never invalidated automatically — delete model_cache/ to force re-download',
        'Model size: typically 2–20 MB for a GBM with 200 estimators on tabular data',
        'model_artifact/ directory in repo root contains training outputs (not the serving cache)',
      ],
      files: [
        'backend/services/model_loader.py',
        'backend/routers/model_info.py',
      ],
      technology: ['mlflow', 'pathlib', 'pyyaml', 'cloudpickle'],
    },
  },
  {
    id: 'azureIdentity',
    label: 'Azure Identity',
    sublabel: 'DefaultAzureCredential · ClientSecretCredential',
    type: 'auth',
    icon: Shield,
    detail: {
      badge: 'Auth',
      description:
        'All Azure SDK calls (azure-ai-ml and azure-storage-blob) use azure-identity for credential management. ' +
        'If AZURE_CLIENT_ID + AZURE_CLIENT_SECRET + AZURE_TENANT_ID are all set in .env, ' +
        'ClientSecretCredential is used (service principal). Otherwise DefaultAzureCredential is used, ' +
        'which tries Azure CLI token, environment variables, managed identity, and Visual Studio in sequence.',
      dataFlow: [
        '1. azure_ml_client.get_ml_client() called on first API request needing AML',
        '2. Read AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, AZURE_TENANT_ID from environment',
        '3. If all three present: use ClientSecretCredential(tenant, client_id, client_secret)',
        '4. Otherwise: use DefaultAzureCredential() (CLI → env vars → managed identity)',
        '5. Credential passed to MLClient(credential=credential, subscription_id=…)',
        '6. Blob Storage calls replicate the same credential-selection logic in batch.py',
        '7. @lru_cache(maxsize=1) ensures credential is built once per process lifetime',
      ],
      keyFacts: [
        'azure-identity >= 1.15.0',
        'ClientSecretCredential requires all 3 env vars to be non-empty',
        'DefaultAzureCredential tries: env vars → workload identity → managed identity → CLI → PowerShell',
        'Credential is shared across MLClient and BlobServiceClient',
        'lru_cache on get_ml_client() prevents re-building credential on every request',
        'No credentials are logged or returned in any API response',
        'AZURE_CLIENT_ID and AZURE_CLIENT_SECRET are optional; blank = interactive login',
      ],
      designDecision:
        'DefaultAzureCredential fallback was chosen so that developers can run the app with just `az login` without creating a service principal, while production deployments can use a service principal or managed identity without any code changes — only environment variables differ.',
      files: [
        'backend/services/azure_ml_client.py',
        'backend/routers/batch.py',
        '.env.example',
      ],
      technology: ['azure-identity 1.15+', 'DefaultAzureCredential', 'ClientSecretCredential'],
    },
  },
]

const ALL_ITEMS: ArchItem[] = [...ORCHESTRATION_ITEMS, ...INFERENCE_ITEMS, ...CLOUD_ITEMS]

const ROUTES = ['/api/broken', '/api/fixed', '/api/model', '/api/batch', '/api/health']
const SDK_PILLS = ['azure-ai-ml 1.14', 'azureml-mlflow 1.60', 'mlflow 2.11', 'azure-storage-blob 12', 'azure-identity 1.15']

// ── Detail Panel ───────────────────────────────────────────────────────────────
function DetailPanel({ item, onClose }: { item: ArchItem; onClose: () => void }) {
  const s = CARD_STYLE[item.type]
  return (
    <div className="fixed inset-y-0 right-0 w-96 bg-slate-900 border-l border-slate-700 z-50 flex flex-col shadow-2xl overflow-y-auto">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700 sticky top-0 bg-slate-900">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${s.dot} bg-opacity-20 ${s.text}`}>
            {item.detail.badge}
          </span>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded">
          <X size={16} />
        </button>
      </div>
      <div className="px-5 py-4 space-y-5">
        <div>
          <div className={`font-semibold text-base ${s.text}`}>{item.label}</div>
          <div className="text-slate-400 text-xs mt-0.5">{item.sublabel}</div>
        </div>
        <div>
          <p className="text-slate-300 text-sm leading-relaxed">{item.detail.description}</p>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Data Flow</div>
          <ol className="space-y-1">
            {item.detail.dataFlow.map((step, i) => (
              <li key={i} className="flex gap-2 text-xs text-slate-300">
                <span className={`shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold mt-0.5 ${s.dot}`} style={{ color: '#0f172a' }}>
                  {i + 1}
                </span>
                <span>{step.replace(/^\d+\.\s*/, '')}</span>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Key Facts</div>
          <ul className="space-y-1">
            {item.detail.keyFacts.map((fact, i) => (
              <li key={i} className="flex gap-2 text-xs text-slate-300">
                <ChevronRight size={12} className="shrink-0 mt-0.5 text-slate-500" />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
        </div>
        {item.detail.designDecision && (
          <div className="rounded-lg border border-violet-500/30 bg-violet-950/40 p-3">
            <div className="text-xs font-bold text-violet-400 mb-1">Design Decision</div>
            <p className="text-xs text-violet-200 leading-relaxed">{item.detail.designDecision}</p>
          </div>
        )}
        <div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Source Files</div>
          <ul className="space-y-1">
            {item.detail.files.map((f, i) => (
              <li key={i} className="text-xs font-mono text-sky-400 bg-slate-800 rounded px-2 py-1">{f}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Technology</div>
          <div className="flex flex-wrap gap-1">
            {item.detail.technology.map((t, i) => (
              <span key={i} className="text-xs bg-slate-800 text-slate-300 border border-slate-700 rounded-full px-2 py-0.5">{t}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Item Card ──────────────────────────────────────────────────────────────────
function ItemCard({ item, selected, onClick }: { item: ArchItem; selected: boolean; onClick: () => void }) {
  const s = CARD_STYLE[item.type]
  const Icon = item.icon
  return (
    <div
      onClick={onClick}
      className={`relative rounded-lg border p-3 cursor-pointer transition-all hover:scale-[1.02] hover:shadow-lg ${s.card} ${selected ? 'ring-2 ring-white/30' : ''}`}
    >
      <div className={`w-6 h-6 rounded mb-2 ${s.dot}`} />
      <Icon size={18} className={`mb-1.5 ${s.icon}`} />
      <div className={`text-xs font-semibold leading-tight ${s.text}`}>{item.label}</div>
      <div className={`text-[10px] mt-0.5 truncate ${s.sub}`}>{item.sublabel}</div>
      {item.bingGrounded && (
        <span className="absolute top-2 right-2 text-[9px] bg-teal-900 text-teal-300 border border-teal-700 rounded-full px-1.5 py-0.5 font-bold">
          GROUNDED
        </span>
      )}
      {item.humanGate && (
        <span className="absolute bottom-2 right-2 text-[9px] bg-orange-900 text-orange-300 border border-orange-700 rounded-full px-1.5 py-0.5 font-bold">
          HUMAN GATE
        </span>
      )}
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────────
export default function ArchitecturePage() {
  const [selected, setSelected] = useState<string | null>(null)
  const selectedItem = selected ? ALL_ITEMS.find(i => i.id === selected) ?? null : null

  function toggle(id: string) {
    setSelected(prev => (prev === id ? null : id))
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-16" style={{ fontFamily: 'system-ui, sans-serif' }}>
      {/* Header */}
      <div className="px-8 pt-8 pb-6">
        <div className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">System Design</div>
        <h1 className="text-3xl font-bold text-white">Architecture</h1>
        <p className="text-slate-400 text-sm mt-1">
          End-to-end system architecture — Azure services, data flows &amp; design decisions
        </p>
      </div>

      <div className="px-8 space-y-6">
        {/* Frontend + ML Platform row */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-full px-4 py-2 text-sm">
            <Globe size={14} className="text-blue-400" />
            <span className="text-slate-200 font-medium">React 18 + Vite 5</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400">port 5173</span>
          </div>
          <div className="text-slate-600 text-xs">↓ /api/* (proxy)</div>
          <div className="flex items-center gap-2 bg-violet-900/40 border border-violet-500/40 rounded-full px-4 py-2 text-sm">
            <CloudCog size={14} className="text-violet-400" />
            <span className="text-violet-200 font-medium">Azure ML Workspace</span>
            <span className="text-slate-500">·</span>
            <span className="text-violet-400/70">azure-ai-ml 1.14</span>
          </div>
        </div>

        {/* Backend box */}
        <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 p-5">
          <div className="flex items-center gap-3 mb-4">
            <Server size={20} className="text-blue-400" />
            <div>
              <span className="text-blue-100 font-semibold">FastAPI Backend</span>
              <span className="text-blue-400/70 text-sm ml-2">· port 8000 · uvicorn</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mb-4">
            {ROUTES.map(r => (
              <span key={r} className="text-xs font-mono bg-blue-950 border border-blue-500/30 text-blue-300 rounded px-2 py-1">{r}</span>
            ))}
          </div>
          <div className="border-t border-blue-500/20 pt-4">
            <div className="text-xs text-slate-500 uppercase tracking-wider mb-3">Core Orchestration</div>
            <div className="grid grid-cols-1 gap-3">
              {ORCHESTRATION_ITEMS.map(item => (
                <ItemCard key={item.id} item={item} selected={selected === item.id} onClick={() => toggle(item.id)} />
              ))}
            </div>
          </div>
        </div>

        {/* Inference Strategies row */}
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mb-3">Inference Strategies</div>
          <div className="grid grid-cols-2 gap-3">
            {INFERENCE_ITEMS.map(item => (
              <ItemCard key={item.id} item={item} selected={selected === item.id} onClick={() => toggle(item.id)} />
            ))}
          </div>
        </div>

        {/* SDK strip */}
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mb-2 text-center">SDK / Data Connectors</div>
          <div className="flex items-center justify-center flex-wrap gap-2">
            {SDK_PILLS.map((pill, i) => (
              <span key={pill} className="flex items-center gap-1.5">
                <span className="text-xs bg-slate-800 border border-slate-700 text-slate-300 rounded-full px-3 py-1 font-mono">{pill}</span>
                {i < SDK_PILLS.length - 1 && <span className="text-slate-600 text-xs">↓</span>}
              </span>
            ))}
          </div>
        </div>

        {/* Cloud Services row */}
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mb-3">Cloud Services</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {CLOUD_ITEMS.map(item => (
              <ItemCard key={item.id} item={item} selected={selected === item.id} onClick={() => toggle(item.id)} />
            ))}
          </div>
        </div>
      </div>

      {/* Detail panel */}
      {selectedItem && (
        <DetailPanel item={selectedItem} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}
