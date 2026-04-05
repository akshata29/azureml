import { useState } from 'react'
import { X, ChevronRight } from 'lucide-react'

// ── Types ──────────────────────────────────────────────────────────────────────
type NodeType = 'start' | 'service' | 'agent' | 'gate' | 'store' | 'outcome'

interface NodeDetail {
  badge: string
  description: string
  files: string[]
  responsibilities: string[]
  technology: string[]
}

interface WFNode {
  id: string
  label: string
  sublabel?: string
  type: NodeType
  x: number
  y: number
  w: number
  h: number
  detail: NodeDetail
}

interface WFEdge {
  from: string
  to: string
  fromFx?: number
  toFx?: number
  dashed?: boolean
}

interface WorkflowDef {
  id: string
  label: string
  description: string
  canvasH: number
  nodes: WFNode[]
  edges: WFEdge[]
}

// ── Styles ─────────────────────────────────────────────────────────────────────
const NODE_STYLE: Record<NodeType, { box: string; text: string; sub: string; dot: string; stroke: string }> = {
  start:   { box: 'bg-cyan-900/50 border-cyan-500/60',       text: 'text-cyan-100',    sub: 'text-cyan-400/70',    dot: 'bg-cyan-400',    stroke: '#22d3ee' },
  service: { box: 'bg-blue-900/40 border-blue-500/50',       text: 'text-blue-100',    sub: 'text-blue-400/70',    dot: 'bg-blue-400',    stroke: '#60a5fa' },
  agent:   { box: 'bg-violet-900/40 border-violet-500/50',   text: 'text-violet-100',  sub: 'text-violet-400/70',  dot: 'bg-violet-400',  stroke: '#a78bfa' },
  gate:    { box: 'bg-orange-900/40 border-orange-500/50',   text: 'text-orange-100',  sub: 'text-orange-400/70',  dot: 'bg-orange-400',  stroke: '#fb923c' },
  store:   { box: 'bg-indigo-900/40 border-indigo-500/50',   text: 'text-indigo-100',  sub: 'text-indigo-400/70',  dot: 'bg-indigo-400',  stroke: '#818cf8' },
  outcome: { box: 'bg-emerald-900/40 border-emerald-500/50', text: 'text-emerald-100', sub: 'text-emerald-400/70', dot: 'bg-emerald-400', stroke: '#34d399' },
}

// ── Workflow Data ──────────────────────────────────────────────────────────────
const WORKFLOWS: WorkflowDef[] = [
  {
    id: 'local',
    label: 'Local Inference',
    description: 'Side-by-side comparison of pyfunc (broken) vs. sklearn (fixed) loading strategies against the same model and customer data.',
    canvasH: 600,
    nodes: [
      {
        id: 'load_sample',
        label: 'Load Sample Customers',
        sublabel: 'GET /api/model/sample-input',
        type: 'start',
        x: 290, y: 20, w: 300, h: 48,
        detail: {
          badge: 'Start',
          description: 'User triggers sample data load. The backend returns 5 representative CustomerRecord objects with diverse profiles (high-risk month-to-month vs. stable two-year contract customers).',
          files: ['backend/routers/model_info.py', 'frontend/src/api/client.js'],
          responsibilities: [
            'Expose GET /api/model/sample-input endpoint',
            'Return 5 hardcoded CustomerRecord objects with realistic values',
            'Frontend stores customers in useState for use by both prediction panels',
            'Validates model is cached before allowing prediction run',
          ],
          technology: ['FastAPI', 'React useState', 'fetch API'],
        },
      },
      {
        id: 'fastapi',
        label: 'FastAPI Backend',
        sublabel: 'backend/main.py · port 8000',
        type: 'service',
        x: 290, y: 120, w: 300, h: 48,
        detail: {
          badge: 'Service',
          description: 'FastAPI receives POST requests on both /api/broken/predict and /api/fixed/predict simultaneously. CORS middleware allows cross-origin requests from the Vite dev server on port 5173.',
          files: ['backend/main.py', 'backend/routers/broken.py', 'backend/routers/fixed.py'],
          responsibilities: [
            'Route POST /api/broken/predict to broken.router',
            'Route POST /api/fixed/predict to fixed.router',
            'Validate CustomerRecord[] payload with Pydantic',
            'Return structured JSON with predictions and error details',
          ],
          technology: ['FastAPI 0.110', 'Pydantic', 'CORSMiddleware', 'uvicorn'],
        },
      },
      {
        id: 'pyfunc',
        label: 'PyFunc Strategy',
        sublabel: 'mlflow.pyfunc.load_model() → PyFuncModel',
        type: 'agent',
        x: 50, y: 230, w: 280, h: 48,
        detail: {
          badge: 'Broken Path',
          description: 'Loads the model via the python_function flavor. Returns a PyFuncModel that wraps the sklearn Pipeline but deliberately hides the sklearn API. All three predict_proba() access attempts fail with AttributeError.',
          files: ['backend/routers/broken.py', 'backend/services/model_loader.py'],
          responsibilities: [
            'Call load_pyfunc_model() → mlflow.pyfunc.load_model()',
            'Run model.predict(features) → binary labels array',
            'Attempt predict_proba() via 3 code paths — all raise AttributeError',
            'Return predictions with null probability_churn + error messages list',
          ],
          technology: ['mlflow.pyfunc', 'PyFuncModel', 'pandas DataFrame'],
        },
      },
      {
        id: 'sklearn',
        label: 'SKLearn Strategy',
        sublabel: 'mlflow.sklearn.load_model() → Pipeline',
        type: 'agent',
        x: 550, y: 230, w: 280, h: 48,
        detail: {
          badge: 'Fixed Path',
          description: 'Loads the model via the sklearn flavor. Returns the raw sklearn Pipeline with full API access. GradientBoostingClassifier in the pipeline supports predict_proba(), returning calibrated churn probability for each customer.',
          files: ['backend/routers/fixed.py', 'backend/services/model_loader.py'],
          responsibilities: [
            'Call load_sklearn_model() → mlflow.sklearn.load_model()',
            'Run model.predict(features) → binary labels',
            'Run model.predict_proba(features) → ndarray shape (n_samples, 2)',
            'Return predictions with probability_churn and probability_retained',
          ],
          technology: ['mlflow.sklearn', 'sklearn.Pipeline', 'GradientBoostingClassifier'],
        },
      },
      {
        id: 'broken_result',
        label: 'Labels Only (no proba)',
        sublabel: 'probability_churn: null · AttributeError logged',
        type: 'store',
        x: 50, y: 350, w: 280, h: 48,
        detail: {
          badge: 'Output',
          description: 'Prediction result with predicted_label (0/1) but null probability_churn. The three failed predict_proba attempts are included in the response for the frontend to display.',
          files: ['backend/routers/broken.py'],
          responsibilities: [
            'Return predicted_label for each customer',
            'Set probability_churn: null for all records',
            'Include attempts[] array with 3 AttributeError traces',
            'Include explanation string for frontend display',
          ],
          technology: ['pydantic', 'JSON'],
        },
      },
      {
        id: 'fixed_result',
        label: 'Labels + Probabilities',
        sublabel: 'probability_churn: 0.0–1.0 · 4 decimal places',
        type: 'store',
        x: 550, y: 350, w: 280, h: 48,
        detail: {
          badge: 'Output',
          description: 'Full prediction result with predicted_label, probability_churn, and probability_retained for every customer. The fix in one line: sklearn.load_model() instead of pyfunc.load_model().',
          files: ['backend/routers/fixed.py'],
          responsibilities: [
            'Return predicted_label for each customer',
            'Return probability_churn = probas[:, 1] rounded to 4dp',
            'Return probability_retained = 1 - probability_churn',
            'Include model_type, model_classes, probability_available in response',
          ],
          technology: ['numpy', 'pydantic', 'JSON'],
        },
      },
      {
        id: 'comparison',
        label: 'Side-by-Side Comparison',
        sublabel: 'BrokenPanel + FixedPanel · ResultsTable',
        type: 'outcome',
        x: 240, y: 470, w: 400, h: 48,
        detail: {
          badge: 'Outcome',
          description: 'The frontend renders both results in a two-column grid, making the null vs. populated probability_churn column immediately visible. The BrokenPanel also shows all three failed prediction attempts.',
          files: ['frontend/src/components/BrokenPanel.jsx', 'frontend/src/components/FixedPanel.jsx', 'frontend/src/components/ResultsTable.jsx'],
          responsibilities: [
            'Render broken results in left column with red header',
            'Render fixed results in right column with green header',
            'Show probability bars for fixed results',
            'Show AttributeError details for broken attempts',
          ],
          technology: ['React', 'CSS Grid', 'HTML table'],
        },
      },
    ],
    edges: [
      { from: 'load_sample', to: 'fastapi' },
      { from: 'fastapi', to: 'pyfunc', fromFx: -100 },
      { from: 'fastapi', to: 'sklearn', fromFx: 100 },
      { from: 'pyfunc', to: 'broken_result' },
      { from: 'sklearn', to: 'fixed_result' },
      { from: 'broken_result', to: 'comparison', toFx: -100 },
      { from: 'fixed_result', to: 'comparison', toFx: 100 },
    ],
  },
  {
    id: 'batch',
    label: 'Batch Scoring',
    description: 'Full Azure ML batch job lifecycle: configure data asset, submit to both deployments, poll job status, and download predictions.csv from Blob Storage.',
    canvasH: 860,
    nodes: [
      {
        id: 'batch_start',
        label: 'Configure Batch Job',
        sublabel: 'BatchJobPanel · data asset URI',
        type: 'start',
        x: 290, y: 20, w: 300, h: 48,
        detail: {
          badge: 'Start',
          description: 'User enters a batch data URI (or uses the BATCH_INPUT_DATA_ID from .env) and selects which deployment to submit to. The UI pre-populates deployment names from GET /api/model/config.',
          files: ['frontend/src/components/BatchJobPanel.jsx', 'backend/routers/model_info.py'],
          responsibilities: [
            'Load deployment names from GET /api/model/config',
            'List available deployments from GET /api/batch/deployments',
            'Allow user to override data asset URI',
            'Provide separate Submit buttons for broken and fixed deployments',
          ],
          technology: ['React', 'FastAPI', 'azure-ai-ml SDK'],
        },
      },
      {
        id: 'batch_router',
        label: 'Batch Router',
        sublabel: 'backend/routers/batch.py · /api/batch/submit',
        type: 'service',
        x: 290, y: 120, w: 300, h: 48,
        detail: {
          badge: 'Service',
          description: 'Handles batch job lifecycle: submit, status polling, output download, and deployment listing. Uses the Azure ML SDK (MLClient) for all AML operations. Returns job name, status, and Studio URL to frontend.',
          files: ['backend/routers/batch.py', 'backend/services/azure_ml_client.py'],
          responsibilities: [
            'POST /api/batch/submit → ml_client.batch_endpoints.invoke()',
            'GET /api/batch/status/{job} → ml_client.jobs.get()',
            'GET /api/batch/output/{job} → download predictions.csv from Blob',
            'GET /api/batch/deployments → ml_client.batch_deployments.list()',
          ],
          technology: ['FastAPI', 'azure-ai-ml', 'azure-storage-blob'],
        },
      },
      {
        id: 'aml_endpoint',
        label: 'Azure ML Batch Endpoint',
        sublabel: 'churn-batch-ep · cpu-cluster Standard_DS3_v2',
        type: 'service',
        x: 290, y: 220, w: 300, h: 48,
        detail: {
          badge: 'Azure ML',
          description: 'The Azure ML batch endpoint hosts both deployments. Jobs auto-scale on the cpu-cluster (0–4 Standard_DS3_v2 nodes). Invoked via MLClient.batch_endpoints.invoke() with a URI_FILE input pointing to customers_batch.parquet.',
          files: ['backend/services/azure_ml_client.py', 'setup/03_deploy_batch_endpoint.py'],
          responsibilities: [
            'Receive invoke call with deployment_name and input data asset URI',
            'Schedule batch job on cpu-cluster compute',
            'Route job to churn-deploy-broken or churn-deploy-fixed based on deployment_name',
            'Return BatchJobResource with job name and status',
          ],
          technology: ['Azure ML Batch Endpoint', 'MLClient.batch_endpoints.invoke()', 'URI_FILE asset'],
        },
      },
      {
        id: 'deploy_broken',
        label: 'Broken Deployment',
        sublabel: 'churn-deploy-broken · batch_score_broken.py',
        type: 'agent',
        x: 50, y: 340, w: 270, h: 48,
        detail: {
          badge: 'Broken Deployment',
          description: 'Uses batch_score_broken.py scoring script. init() loads via mlflow.pyfunc.load_model(). run() calls predict_proba() which raises AttributeError. Output CSV has null probability column.',
          files: ['backend/scoring_scripts/batch_score_broken.py'],
          responsibilities: [
            'init(): load model with mlflow.pyfunc.load_model()',
            'run(): call model.predict() for labels',
            'run(): attempt predict_proba() — fails with AttributeError',
            'Write CSV per mini-batch: CustomerId, label, null proba, error text',
          ],
          technology: ['mlflow.pyfunc', 'PyFuncModel', 'pandas', 'Azure ML scoring script'],
        },
      },
      {
        id: 'deploy_fixed',
        label: 'Fixed Deployment',
        sublabel: 'churn-deploy-fixed · batch_score_fixed.py',
        type: 'agent',
        x: 560, y: 340, w: 270, h: 48,
        detail: {
          badge: 'Fixed Deployment',
          description: 'Uses batch_score_fixed.py scoring script. init() loads via mlflow.sklearn.load_model(). run() calls predict_proba() successfully, returning calibrated P(churn) for every record in the mini-batch.',
          files: ['backend/scoring_scripts/batch_score_fixed.py'],
          responsibilities: [
            'init(): load model with mlflow.sklearn.load_model()',
            'run(): call model.predict() for binary labels',
            'run(): call model.predict_proba() — returns (n, 2) array',
            'Write CSV per mini-batch: CustomerId, label, probability_churn, probability_retained',
          ],
          technology: ['mlflow.sklearn', 'sklearn.Pipeline', 'pandas', 'Azure ML scoring script'],
        },
      },
      {
        id: 'poll_status',
        label: 'Poll Job Status',
        sublabel: 'GET /api/batch/status/{job_name} — manual refresh',
        type: 'gate',
        x: 240, y: 460, w: 400, h: 48,
        detail: {
          badge: 'Human Gate',
          description: 'User manually refreshes job status in the UI. The Refresh button calls GET /api/batch/status/{job_name} which queries MLClient.jobs.get(). This is a manual feedback loop — no automated polling — so the user can observe the Azure ML job lifecycle in real time.',
          files: ['backend/routers/batch.py', 'frontend/src/components/BatchJobPanel.jsx'],
          responsibilities: [
            'User clicks Refresh to trigger GET /api/batch/status',
            'ml_client.jobs.get(job_name) returns current BatchJobResource',
            'Status values: NotStarted → Running → Completed / Failed',
            'Frontend auto-loads output when status first reaches Completed',
          ],
          technology: ['azure-ai-ml', 'ml_client.jobs.get()', 'React state'],
        },
      },
      {
        id: 'blob_out',
        label: 'predictions.csv in Blob Storage',
        sublabel: 'azureml/{child_id}/score/predictions.csv',
        type: 'store',
        x: 240, y: 580, w: 400, h: 48,
        detail: {
          badge: 'Output Store',
          description: 'Azure ML writes the scoring output to workspaceblobstore. Path format is azureml/{child_job_id}/score/predictions.csv. File is space-separated CSV. Broken output has null/empty probability column; fixed output has 4dp probabilities.',
          files: ['backend/routers/batch.py'],
          responsibilities: [
            'Receive mini-batch outputs written by scoring script run()',
            'Aggregate results from all mini-batches into single predictions.csv',
            'Store in workspaceblobstore container at predictable path',
            'Expose via BlobServiceClient for backend download',
          ],
          technology: ['Azure Blob Storage', 'workspaceblobstore', 'CSV format'],
        },
      },
      {
        id: 'download_output',
        label: 'Download + Parse Output',
        sublabel: 'GET /api/batch/output/{job_name}',
        type: 'service',
        x: 240, y: 680, w: 400, h: 48,
        detail: {
          badge: 'Service',
          description: 'Backend uses azure-storage-blob to download predictions.csv, parses it with csv.reader (space-separated), and returns up to max_rows=10 parsed rows as JSON. Frontend displays them in a table for comparison.',
          files: ['backend/routers/batch.py'],
          responsibilities: [
            'List child jobs to find the scoring job ID',
            'Read workspaceblobstore account and container from AML datastore API',
            'Download predictions.csv via BlobServiceClient.get_blob_client().download_blob()',
            'Parse CSV and return first N rows as structured JSON',
          ],
          technology: ['azure-storage-blob', 'csv.reader', 'BlobServiceClient'],
        },
      },
      {
        id: 'batch_outcome',
        label: 'Batch Comparison Complete',
        sublabel: 'Broken: null probabilities · Fixed: full probabilities',
        type: 'outcome',
        x: 215, y: 780, w: 450, h: 48,
        detail: {
          badge: 'Outcome',
          description: 'Both batch job outputs are displayed in the frontend. The broken deployment predictions.csv contains only labels with null/error probability column. The fixed deployment CSV contains calibrated P(churn) values for every record, proving the fix works at batch scale.',
          files: ['frontend/src/components/BatchJobPanel.jsx'],
          responsibilities: [
            'Display job name, status, and Studio URL for each job',
            'Show parsed predictions.csv rows in table after Completed',
            'Allow side-by-side comparison of broken vs fixed output',
            'Confirm fix works at batch scale (not just local API call)',
          ],
          technology: ['React', 'HTML table'],
        },
      },
    ],
    edges: [
      { from: 'batch_start', to: 'batch_router' },
      { from: 'batch_router', to: 'aml_endpoint' },
      { from: 'aml_endpoint', to: 'deploy_broken', fromFx: -100 },
      { from: 'aml_endpoint', to: 'deploy_fixed', fromFx: 100 },
      { from: 'deploy_broken', to: 'poll_status', toFx: -100 },
      { from: 'deploy_fixed', to: 'poll_status', toFx: 100 },
      { from: 'poll_status', to: 'blob_out' },
      { from: 'blob_out', to: 'download_output' },
      { from: 'download_output', to: 'batch_outcome' },
    ],
  },
]

// ── Edge drawing helpers ───────────────────────────────────────────────────────
function nodeCenter(node: WFNode) {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 }
}

function nodeBottom(node: WFNode, fx = 0) {
  return { x: node.x + node.w / 2 + fx, y: node.y + node.h }
}

function nodeTop(node: WFNode, fx = 0) {
  return { x: node.x + node.w / 2 + fx, y: node.y }
}

function EdgePath({ edge, nodes }: { edge: WFEdge; nodes: WFNode[] }) {
  const fromNode = nodes.find(n => n.id === edge.from)
  const toNode   = nodes.find(n => n.id === edge.to)
  if (!fromNode || !toNode) return null

  const from = nodeBottom(fromNode, edge.fromFx ?? 0)
  const to   = nodeTop(toNode, edge.toFx ?? 0)
  const mid  = (from.y + to.y) / 2

  const d = `M ${from.x},${from.y} C ${from.x},${mid} ${to.x},${mid} ${to.x},${to.y}`
  const stroke = NODE_STYLE[toNode.type].stroke

  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeDasharray={edge.dashed ? '6 3' : undefined}
        strokeOpacity={0.6}
      />
      {/* Arrowhead */}
      <polygon
        points={`${to.x},${to.y} ${to.x - 5},${to.y - 8} ${to.x + 5},${to.y - 8}`}
        fill={stroke}
        fillOpacity={0.8}
      />
    </g>
  )
}

// ── Detail Panel ───────────────────────────────────────────────────────────────
function NodeDetailPanel({ node, onClose }: { node: WFNode; onClose: () => void }) {
  const s = NODE_STYLE[node.type]
  return (
    <div className="fixed inset-y-0 right-0 w-96 bg-slate-900 border-l border-slate-700 z-50 flex flex-col shadow-2xl overflow-y-auto">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700 sticky top-0 bg-slate-900">
        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${s.dot} bg-opacity-20 ${s.text}`}>
          {node.detail.badge}
        </span>
        <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded">
          <X size={16} />
        </button>
      </div>
      <div className="px-5 py-4 space-y-4">
        <div>
          <div className={`font-semibold text-base ${s.text}`}>{node.label}</div>
          {node.sublabel && <div className="text-slate-400 text-xs mt-0.5">{node.sublabel}</div>}
        </div>
        <p className="text-slate-300 text-sm leading-relaxed">{node.detail.description}</p>
        <div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Responsibilities</div>
          <ul className="space-y-1">
            {node.detail.responsibilities.map((r, i) => (
              <li key={i} className="flex gap-2 text-xs text-slate-300">
                <ChevronRight size={12} className="shrink-0 mt-0.5 text-slate-500" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Source Files</div>
          <ul className="space-y-1">
            {node.detail.files.map((f, i) => (
              <li key={i} className="text-xs font-mono text-sky-400 bg-slate-800 rounded px-2 py-1">{f}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Technology</div>
          <div className="flex flex-wrap gap-1">
            {node.detail.technology.map((t, i) => (
              <span key={i} className="text-xs bg-slate-800 text-slate-300 border border-slate-700 rounded-full px-2 py-0.5">{t}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Canvas ─────────────────────────────────────────────────────────────────────
function WorkflowCanvas({ wf, onSelect }: { wf: WorkflowDef; onSelect: (id: string) => void }) {
  return (
    <div className="relative overflow-x-auto">
      <svg width={880} height={wf.canvasH} className="block mx-auto">
        {/* Edges */}
        {wf.edges.map((edge, i) => (
          <EdgePath key={i} edge={edge} nodes={wf.nodes} />
        ))}
        {/* Nodes */}
        {wf.nodes.map(node => {
          const s = NODE_STYLE[node.type]
          return (
            <foreignObject key={node.id} x={node.x} y={node.y} width={node.w} height={node.h}>
              <div
                className={`h-full rounded-lg border cursor-pointer hover:brightness-125 transition-all px-3 py-2 flex flex-col justify-center ${s.box}`}
                onClick={() => onSelect(node.id)}
              >
                <div className={`text-xs font-semibold leading-tight ${s.text}`}>{node.label}</div>
                {node.sublabel && (
                  <div className={`text-[10px] truncate mt-0.5 ${s.sub}`}>{node.sublabel}</div>
                )}
              </div>
            </foreignObject>
          )
        })}
      </svg>
    </div>
  )
}

// ── Legend ─────────────────────────────────────────────────────────────────────
const LEGEND_ITEMS: { type: NodeType; label: string }[] = [
  { type: 'start',   label: 'Trigger' },
  { type: 'service', label: 'Service / API' },
  { type: 'agent',   label: 'Inference Strategy' },
  { type: 'gate',    label: 'Human Gate' },
  { type: 'store',   label: 'Data Store' },
  { type: 'outcome', label: 'Outcome' },
]

// ── Page ───────────────────────────────────────────────────────────────────────
export default function WorkflowPage() {
  const [activeTab, setActiveTab] = useState<string>(WORKFLOWS[0].id)
  const [selected, setSelected]   = useState<string | null>(null)

  const wf = WORKFLOWS.find(w => w.id === activeTab)!
  const selectedNode = selected ? wf.nodes.find(n => n.id === selected) ?? null : null

  function handleSelect(id: string) {
    setSelected(prev => (prev === id ? null : id))
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-16" style={{ fontFamily: 'system-ui, sans-serif' }}>
      {/* Header */}
      <div className="px-8 pt-8 pb-6">
        <div className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">Process Design</div>
        <h1 className="text-3xl font-bold text-white">Workflows</h1>
        <p className="text-slate-400 text-sm mt-1">
          Step-by-step data flows for local inference and Azure ML batch scoring
        </p>
      </div>

      <div className="px-8">
        {/* Tabs */}
        <div className="flex gap-1 mb-1">
          {WORKFLOWS.map(w => (
            <button
              key={w.id}
              onClick={() => { setActiveTab(w.id); setSelected(null) }}
              className={`px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
                activeTab === w.id
                  ? 'bg-slate-800 text-white border border-b-0 border-slate-700'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>

        {/* Canvas area */}
        <div className="rounded-xl border border-slate-700 bg-slate-900 p-6">
          {/* Description + legend */}
          <div className="flex items-start justify-between gap-4 mb-6">
            <p className="text-slate-400 text-sm max-w-xl">{wf.description}</p>
            <div className="flex flex-wrap gap-3 shrink-0">
              {LEGEND_ITEMS.map(({ type, label }) => (
                <div key={type} className="flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${NODE_STYLE[type].dot}`} />
                  <span className="text-xs text-slate-400">{label}</span>
                </div>
              ))}
            </div>
          </div>

          <WorkflowCanvas
            key={wf.id}
            wf={wf}
            onSelect={handleSelect}
          />
        </div>
      </div>

      {selectedNode && (
        <NodeDetailPanel node={selectedNode} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}
