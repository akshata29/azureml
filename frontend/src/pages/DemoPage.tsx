import { useState } from 'react'
import {
  Microscope, Wrench, CloudCog, BookOpen,
  ToggleLeft, ToggleRight, ChevronLeft, ChevronRight as ChevRight,
} from 'lucide-react'

// ── Colour palettes ────────────────────────────────────────────────────────────
interface ActColors {
  text: string; border: string; bg: string; badge: string; dot: string
  tabActive: string; tabInactive: string; highlight: string
  gateBg: string; bizBg: string; outputText: string
}

const C_RED: ActColors = {
  text: 'text-red-300', border: 'border-red-500/40', bg: 'bg-red-950/30',
  badge: 'bg-red-900 text-red-200', dot: 'bg-red-400',
  tabActive: 'border-red-400 text-red-200 bg-red-950/40',
  tabInactive: 'text-slate-400 hover:text-red-300',
  highlight: 'text-red-300',
  gateBg: 'bg-red-900/40 border-red-500/50',
  bizBg: 'bg-red-950/40 border-red-500/30',
  outputText: 'text-red-200',
}
const C_EMERALD: ActColors = {
  text: 'text-emerald-300', border: 'border-emerald-500/40', bg: 'bg-emerald-950/30',
  badge: 'bg-emerald-900 text-emerald-200', dot: 'bg-emerald-400',
  tabActive: 'border-emerald-400 text-emerald-200 bg-emerald-950/40',
  tabInactive: 'text-slate-400 hover:text-emerald-300',
  highlight: 'text-emerald-300',
  gateBg: 'bg-emerald-900/40 border-emerald-500/50',
  bizBg: 'bg-emerald-950/40 border-emerald-500/30',
  outputText: 'text-emerald-200',
}
const C_BLUE: ActColors = {
  text: 'text-blue-300', border: 'border-blue-500/40', bg: 'bg-blue-950/30',
  badge: 'bg-blue-900 text-blue-200', dot: 'bg-blue-400',
  tabActive: 'border-blue-400 text-blue-200 bg-blue-950/40',
  tabInactive: 'text-slate-400 hover:text-blue-300',
  highlight: 'text-blue-300',
  gateBg: 'bg-blue-900/40 border-blue-500/50',
  bizBg: 'bg-blue-950/40 border-blue-500/30',
  outputText: 'text-blue-200',
}
const C_VIOLET: ActColors = {
  text: 'text-violet-300', border: 'border-violet-500/40', bg: 'bg-violet-950/30',
  badge: 'bg-violet-900 text-violet-200', dot: 'bg-violet-400',
  tabActive: 'border-violet-400 text-violet-200 bg-violet-950/40',
  tabInactive: 'text-slate-400 hover:text-violet-300',
  highlight: 'text-violet-300',
  gateBg: 'bg-violet-900/40 border-violet-500/50',
  bizBg: 'bg-violet-950/40 border-violet-500/30',
  outputText: 'text-violet-200',
}

// ── Data types ─────────────────────────────────────────────────────────────────
interface AgentCard {
  name: string
  model: string
  file: string
  grounded?: boolean
}

interface DemoStep {
  id: string
  title: string
  uiNav?: string
  story: string
  agents?: AgentCard[]
  outputSnippet?: string
  businessPoint?: string
  highlights?: string[]
  isGate?: boolean
  gateLabel?: string
}

interface DemoAct {
  n: number
  label: string
  subtitle: string
  Icon: React.ElementType
  colors: ActColors
  duration: string
  overview: string
  steps: DemoStep[]
}

// ── Demo persona + acts ────────────────────────────────────────────────────────
const PERSONA = {
  name: 'Priya Nair',
  role: 'Senior Data Scientist',
  company: 'Contoso Telecom',
  location: 'Redmond, WA',
  age: 32,
  goal: 'Deliver weekly churn probability report to executive risk dashboard',
  criticalRisk: 'Batch pipeline has been outputting null probability_churn for 3 weeks — 3.5 M customer records have NO probability scores in Salesforce',
  goldenThread: 'Priya discovers that swapping mlflow.pyfunc for mlflow.sklearn in her scoring script is the one-line fix that unblocks her entire churn risk model',
}

const ACTS: DemoAct[] = [
  {
    n: 1,
    label: 'The Broken Pipeline',
    subtitle: 'Discovering Why predict_proba() Fails',
    Icon: Microscope,
    colors: C_RED,
    duration: '8 min',
    overview: 'Priya\'s batch pipeline completes successfully but every probability_churn cell is null. We reproduce the exact error interactively, try all three common workarounds, and confirm none of them work.',
    steps: [
      {
        id: '1_load',
        title: 'Load Sample Customer Data',
        uiNav: 'Navigate to: Predict Demo tab → Click "📋 Load 5 Sample Customers"',
        story: 'Priya has 5 representative customer records from her weekly scoring run. She loads them into the demo to replicate the issue locally before debugging the batch endpoint. The 5 customers range from a high-risk 28-year-old on a month-to-month contract with 8 support tickets to a stable 62-year-old on a two-year contract.',
        businessPoint: 'The customers represent the diversity of Contoso Telecom\'s 3.5M subscriber base. Without churn probabilities, the retention team cannot prioritize which customers need outreach this week.',
        highlights: ['Load 5 Sample Customers button in input bar', 'Customer count indicator once loaded', 'Status bar showing model cache state'],
      },
      {
        id: '1_download',
        title: 'Download Model from Azure ML',
        uiNav: 'Navigate to: Status Bar → Click "⬇ Download Model from AML"',
        story: 'Before running any predictions, the model must be downloaded from the Azure ML Model Registry to the local server cache. The MLClient uses DefaultAzureCredential to authenticate, then pulls the registered customer-churn-classifier v1 artifact to model_cache/. This mirrors what the batch endpoint does at job startup.',
        agents: [{ name: 'Model Loader Service', model: 'mlflow.pyfunc + mlflow.sklearn', file: 'backend/services/model_loader.py' }],
        businessPoint: 'The same model file is used by both the broken and fixed paths. The issue is not with the model itself — it\'s with which loading function is called.',
        highlights: ['Status dot changes from gray to green after download', 'Model version badge in status bar', 'Flavors listed: sklearn + python_function'],
      },
      {
        id: '1_run_broken',
        title: 'Run Broken Prediction',
        uiNav: 'Navigate to: Predict Demo tab → Click "▶ Run (Broken Path)"',
        story: 'Priya clicks Run on the left panel. The backend calls mlflow.pyfunc.load_model() and returns a PyFuncModel. It calls model.predict() which works fine — but then tries predict_proba() three different ways and all three raise AttributeError. The results table shows predicted_label for all 5 customers but probability_churn is null.',
        agents: [{ name: 'PyFunc Strategy', model: 'mlflow.pyfunc.load_model()', file: 'backend/routers/broken.py' }],
        outputSnippet: `{
  "strategy": "mlflow.pyfunc.load_model()",
  "model_type": "PyFuncModel",
  "probability_available": false,
  "predictions": [
    { "CustomerId": "C00042", "predicted_label": 1,
      "predicted_label_text": "Churned",
      "probability_churn": null },
    { "CustomerId": "C00107", "predicted_label": 0,
      "predicted_label_text": "Retained",
      "probability_churn": null }
  ],
  "attempts": [
    { "code": "model.predict_proba(df)",
      "success": false,
      "error": "AttributeError: 'PyFuncModel' object has no attribute 'predict_proba'" },
    { "code": "model.get_raw_model().predict_proba(df)",
      "success": false,
      "error": "AttributeError: 'PyFuncModel' object has no attribute 'get_raw_model'" },
    { "code": "model.unwrap_python_model().predict_proba(df)",
      "success": false,
      "error": "AttributeError: 'NativeModelWrapper' object has no attribute 'predict_proba'" }
  ]
}`,
        businessPoint: 'Binary labels (Churned/Retained) are not enough. Without probability scores, the retention team cannot rank customers by churn risk, set threshold-based alerts, or feed calibrated scores to the Salesforce scoring model.',
        highlights: ['Red "❌ Broken" card header', 'probability_churn column showing null for all rows', 'Three attempt items all showing failure with AttributeError', 'model_type badge showing PyFuncModel'],
        isGate: false,
      },
      {
        id: '1_inspect_attempts',
        title: 'Inspect the Three Failed Workarounds',
        uiNav: 'Navigate to: Predict Demo tab → Broken panel → Scroll to "predict_proba() attempts" section',
        story: 'Priya reviews the three red attempt cards. Attempt 1 (direct .predict_proba()) fails because the method doesn\'t exist on PyFuncModel. Attempt 2 (get_raw_model()) fails because that\'s not a real MLflow API. Attempt 3 (unwrap_python_model()) gets one layer deeper but NativeModelWrapper also doesn\'t expose predict_proba().',
        businessPoint: 'This exhausts all common workarounds. The only real solution is to change the load function — there is no way to "unwrap" pyfunc to reach predict_proba within the pyfunc interface.',
        highlights: ['attempt-item.fail code cards', 'AttributeError messages in red text', 'Three separate code paths all shown side-by-side'],
        isGate: true,
        gateLabel: 'Human decision: Accept that pyfunc flavor cannot expose predict_proba — apply the loading-flavor fix',
      },
    ],
  },
  {
    n: 2,
    label: 'The One-Line Fix',
    subtitle: 'mlflow.sklearn.load_model() Restores Everything',
    Icon: Wrench,
    colors: C_EMERALD,
    duration: '6 min',
    overview: 'With the problem confirmed, Priya runs the same 5 customer records through the fixed loading strategy and sees calibrated probability scores for every row. The fix is a single function call change.',
    steps: [
      {
        id: '2_run_fixed',
        title: 'Run Fixed Prediction',
        uiNav: 'Navigate to: Predict Demo tab → Click "▶ Run (Fixed Path)"',
        story: 'On the right panel, the backend now calls mlflow.sklearn.load_model() which returns the raw sklearn Pipeline. The Pipeline\'s GradientBoostingClassifier fully supports predict_proba(). All 5 customers now have calibrated churn probability scores ranging from 0.12 (stable long-term customer) to 0.91 (high-risk month-to-month subscriber with 8 support tickets).',
        agents: [{ name: 'SKLearn Strategy', model: 'mlflow.sklearn.load_model()', file: 'backend/routers/fixed.py' }],
        outputSnippet: `{
  "strategy": "mlflow.sklearn.load_model()",
  "model_type": "Pipeline",
  "model_classes": [0, 1],
  "probability_available": true,
  "predictions": [
    { "CustomerId": "C00042", "predicted_label": 1,
      "predicted_label_text": "Churned",
      "probability_churn": 0.8734,
      "probability_retained": 0.1266 },
    { "CustomerId": "C00107", "predicted_label": 0,
      "predicted_label_text": "Retained",
      "probability_churn": 0.1182,
      "probability_retained": 0.8818 },
    { "CustomerId": "C00215", "predicted_label": 1,
      "probability_churn": 0.9147, "probability_retained": 0.0853 }
  ],
  "explanation": "mlflow.sklearn.load_model() returns the sklearn Pipeline directly."
}`,
        businessPoint: 'C00042 has a 87.3% churn probability — Priya would flag this customer for an immediate retention offer. C00107 at 11.8% is stable. These scores are now actionable for the retention team.',
        highlights: ['Green "✅ Fixed" card header', 'probability_churn column with numerical values', 'Probability bar visualisations in the results table', 'model_type badge showing Pipeline'],
      },
      {
        id: '2_compare',
        title: 'Side-by-Side Comparison',
        uiNav: 'Navigate to: Predict Demo tab → View both panels simultaneously',
        story: 'Priya can now see exactly the difference: the left panel (pyfunc) shows null probability_churn for all rows; the right panel (sklearn) shows calibrated scores 0.12–0.91. The model_type badge confirms the loaded object type in each case. Both panels used identical input data and the same model.pkl file from Azure ML.',
        businessPoint: 'Same model artifact. Same input data. Same infrastructure. The only difference is one function name: pyfunc vs. sklearn in the scoring script\'s init(). This is the exact change Priya needs to make in her production batch scoring script.',
        highlights: ['Null probability cells on left vs. filled cells on right', 'Probability bar visualisations only on right panel', 'model_type: PyFuncModel vs. Pipeline badges'],
      },
      {
        id: '2_model_info',
        title: 'Inspect MLmodel Flavors',
        uiNav: 'Navigate to: Model Info tab',
        story: 'Priya navigates to the Model Info tab to see the MLmodel YAML that was registered when the model was trained with mlflow.sklearn.log_model(). The YAML shows both flavors — sklearn and python_function — registered from the same model artifact. This makes clear why both load functions work, and why only one exposes predict_proba().',
        outputSnippet: `# MLmodel YAML (simplified)
flavors:
  sklearn:
    sklearn_version: "1.4.2"
    pickled_model: model.pkl
  python_function:
    loader_module: mlflow.sklearn
    python_version: "3.11"`,
        businessPoint: 'Every MLflow sklearn model has this dual-flavor structure. Knowing this, teams can choose the right load flavor for their use case: pyfunc for framework-agnostic serving, sklearn for full sklearn API access.',
        highlights: ['MLmodel YAML viewer with syntax highlighting', 'Flavors section showing both sklearn and python_function', 'Color-coded flavor badges (sklearn=green, python_function=yellow)'],
        isGate: true,
        gateLabel: 'Human decision: Confirm the fix applies to batch scoring scripts — update batch_score_broken.py in production',
      },
    ],
  },
  {
    n: 3,
    label: 'Batch Scoring at Scale',
    subtitle: 'Validating the Fix in Azure ML Batch Endpoints',
    Icon: CloudCog,
    colors: C_BLUE,
    duration: '10 min',
    overview: 'Priya validates the fix at scale by submitting both batch deployments — broken (pyfunc) and fixed (sklearn) — to the Azure ML batch endpoint. She then polls status and downloads the predictions.csv output to confirm probability scores are populated in the fixed deployment.',
    steps: [
      {
        id: '3_config',
        title: 'Configure Batch Job',
        uiNav: 'Navigate to: Batch Jobs tab → Review endpoint and deployment config',
        story: 'The Batch Jobs tab shows the configured endpoint (churn-batch-ep) and the two deployments retrieved from Azure ML. Priya enters or confirms the data asset URI for the batch parquet file (customers_batch.parquet registered as a Data asset in AML). The BATCH_INPUT_DATA_ID was set in .env after the setup scripts ran.',
        businessPoint: 'The batch endpoint has been running weekly jobs for 3 weeks — all producing null probability output. Priya can now see which deployment is the culprit and submit a corrected job before the next scheduled run.',
        highlights: ['Endpoint name from config API', 'Deployment names: churn-deploy-broken + churn-deploy-fixed', 'Data asset URI input field with fallback to env var'],
      },
      {
        id: '3_submit_broken',
        title: 'Submit Broken Batch Job',
        uiNav: 'Navigate to: Batch Jobs tab → Click "Submit Broken" button',
        story: 'Priya submits a job to the broken (pyfunc) deployment. The backend calls ml_client.batch_endpoints.invoke() with deployment_name=churn-deploy-broken. Azure ML queues the job on cpu-cluster. The job name and Azure ML Studio URL are returned immediately, even though the job is still initialising.',
        businessPoint: 'The broken deployment will reproduce the null probability issue at the batch level — providing irrefutable evidence for the Jira ticket and support case.',
        highlights: ['Submit Broken button triggering API call', 'Job appears in job list with NotStarted status', 'Studio URL link opens the job in Azure ML portal'],
      },
      {
        id: '3_submit_fixed',
        title: 'Submit Fixed Batch Job',
        uiNav: 'Navigate to: Batch Jobs tab → Click "Submit Fixed" button',
        story: 'Priya submits a second job to the fixed (sklearn) deployment. Both jobs now run in parallel on the cpu-cluster. The fixed job uses batch_score_fixed.py which calls mlflow.sklearn.load_model() — the same fix that resolved the local test.',
        businessPoint: 'Running both deployments in parallel on the same input data is the most direct A/B test possible: identical data, identical model artifact, different scoring script, different output CSVs.',
        highlights: ['Both jobs visible in job list simultaneously', 'Different deployment labels for each job', 'Status updating from NotStarted to Running'],
      },
      {
        id: '3_poll',
        title: 'Poll Job Status',
        uiNav: 'Navigate to: Batch Jobs tab → Click "↻ Refresh" for each job',
        story: 'Priya refreshes job status every 30–60 seconds. Azure ML shows: NotStarted → Preparing → Running → Completed. The frontend shows the status badge for each job and provides a direct Studio URL to watch logs in the Azure ML portal. When a job reaches Completed, the output table automatically loads.',
        businessPoint: 'A typical batch job on Standard_DS3_v2 with 1 mini-batch of ~500 customers takes 3–5 minutes including cluster cold-start time (first job may take longer if cluster scaled from 0 nodes).',
        highlights: ['Status badge colour changes: gray → blue → green', 'Studio URL for full log visibility', 'Auto-load of output when Completed is detected'],
        isGate: true,
        gateLabel: 'Human decision: Wait for both jobs to reach Completed status before downloading output',
      },
      {
        id: '3_output',
        title: 'Download and Compare Output',
        uiNav: 'Navigate to: Batch Jobs tab → Completed jobs → Output table',
        story: 'After both jobs complete, Priya clicks to view output for each. The backend finds the child scoring job, reads the workspaceblobstore datastore config, and downloads predictions.csv. The broken job output shows null or empty probability_churn. The fixed job output shows calibrated probability scores for every record — proving the fix works at batch scale.',
        outputSnippet: `# Fixed deployment predictions.csv (first 3 rows)
CustomerId predicted_label probability_churn probability_retained
C00042     1               0.8734            0.1266
C00107     0               0.1182            0.8818
C00215     1               0.9147            0.0853

# Broken deployment predictions.csv (first 3 rows)
CustomerId predicted_label probability_churn proba_error
C00042     1               None              AttributeError: no predict_proba
C00107     0               None              AttributeError: no predict_proba`,
        businessPoint: 'The fixed deployment now produces the exact CSV format that the Salesforce data pipeline expects: CustomerId, predicted_label, probability_churn, probability_retained. This output can go straight to the executive churn dashboard.',
        highlights: ['predictions.csv rows displayed per job', 'probability_churn populated in fixed output', 'null / None in broken output for same column', 'Total rows count from backend response'],
      },
    ],
  },
  {
    n: 4,
    label: 'Audit & Architecture',
    subtitle: 'Understanding, Governing, and Documenting the Fix',
    Icon: BookOpen,
    colors: C_VIOLET,
    duration: '5 min',
    overview: 'Priya reviews the architecture diagram and workflow pages to fully understand the system she\'s working in, and confirms the MLmodel YAML shows the flavor registration that caused the bug. This closes the loop: she can now write the post-mortem and update the team\'s scoring script template.',
    steps: [
      {
        id: '4_arch',
        title: 'Review System Architecture',
        uiNav: 'Navigate to: Architecture page',
        story: 'The Architecture page shows the full stack: React frontend → FastAPI backend → Model Loader Service → PyFunc Strategy (broken) and SKLearn Strategy (fixed) → Azure ML Workspace, Blob Storage, and Azure Identity. Priya clicks each component to see exact file paths, data flow steps, and the design decision rationale.',
        businessPoint: 'Understanding the full data flow from scoring script to Blob output is essential for the post-mortem. The architecture page makes this visible without digging through code.',
        highlights: ['Model Loader Service card in Orchestration row', 'PyFunc vs SKLearn inference strategy cards', 'Azure ML Workspace detail panel showing SDK versions'],
      },
      {
        id: '4_workflow',
        title: 'Trace the Batch Scoring Workflow',
        uiNav: 'Navigate to: Workflow page → Batch Scoring tab',
        story: 'The Workflow page\'s Batch Scoring tab shows the complete node graph: Configure → Submit → Batch Endpoint → Broken Deployment | Fixed Deployment → Poll Status → Blob Storage → Download Output → Comparison. Priya clicks the Poll Job Status (gate) node to see the human decision point.',
        businessPoint: 'The workflow diagram is documentation. Priya can share this page URL with the platform team and support engineer to explain exactly where in the pipeline the issue occurs and what the remediation path looks like.',
        highlights: ['Batch Scoring workflow tab', 'Broken vs Fixed deployment nodes at same Y level', 'Orange gate node for Poll Job Status', 'Edge paths connecting deployment to outcome'],
      },
      {
        id: '4_registry',
        title: 'Review Model Strategy Registry',
        uiNav: 'Navigate to: Settings → Model Strategy Registry',
        story: 'The Settings page lists both inference strategies with their full scoring script code, loading method, and metadata. Priya can see the exact init() and run() code for both strategies, confirming the single-line difference between broken and fixed. The page is read-only — it\'s a reference, not a configuration panel.',
        businessPoint: 'The Settings page becomes the canonical reference document for new team members. Any data scientist who encounters predict_proba issues can come here to see the exact fix, the scoring script pattern, and the reasoning behind it.',
        highlights: ['Strategy list with green/red indicators', 'init() function showing the one-line difference', 'System prompt (scoring script) section with full code', 'Read-only padlock icons throughout'],
        isGate: true,
        gateLabel: 'Human decision: Apply mlflow.sklearn.load_model() fix to production scoring script and close the support ticket',
      },
    ],
  },
]

// ── Old World vs AI World table ────────────────────────────────────────────────
const COMPARISONS = [
  { old: 'Debug predict_proba() failure by reading MLflow source code', ai: 'Interactive side-by-side comparison shows the failure path and all three workarounds instantly' },
  { old: 'Submit support ticket and wait for Azure ML team response (days)', ai: 'Root cause is visible in the demo within 5 minutes: pyfunc flavor hides sklearn API' },
  { old: 'Batch job succeeds but CSV column is silently null — hard to diagnose', ai: 'Both broken and fixed batch deployments run in parallel; output comparison is immediate' },
  { old: 'New team member spends a week understanding MLflow flavor architecture', ai: 'Architecture + Workflow pages explain the full stack with clickable data-flow details' },
  { old: 'Fix is undocumented — next project repeats the same mistake', ai: 'Model Strategy Registry captures the fix, scoring scripts, and reasoning as living documentation' },
  { old: 'Executive asks "why is churn probability blank?" — no clear answer', ai: 'Demo Playbook walks any stakeholder through the cause, fix, and business impact in 10 minutes' },
]

// ── Page ───────────────────────────────────────────────────────────────────────
export default function DemoPage() {
  const [activeAct, setActiveAct]       = useState<number>(0)
  const [activeStep, setActiveStep]     = useState<number>(0)
  const [execMode, setExecMode]         = useState<boolean>(false)

  const act  = ACTS[activeAct]
  const step = act.steps[activeStep]
  const c    = act.colors

  function goStep(delta: number) {
    const next = activeStep + delta
    if (next >= 0 && next < act.steps.length) setActiveStep(next)
  }

  function switchAct(idx: number) {
    setActiveAct(idx)
    setActiveStep(0)
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-16" style={{ fontFamily: 'system-ui, sans-serif' }}>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="px-8 pt-8 pb-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">Sales Engineering</div>
            <h1 className="text-3xl font-bold text-white">Demo Playbook</h1>
            <p className="text-slate-400 text-sm mt-1">
              Guided walkthrough · {ACTS.length} acts · {ACTS.reduce((s, a) => s + a.steps.length, 0)} steps
            </p>
          </div>
          {/* Executive Mode toggle */}
          <button
            onClick={() => setExecMode(v => !v)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 transition-colors text-sm"
          >
            {execMode
              ? <><ToggleRight size={18} className="text-emerald-400" /><span className="text-emerald-300 font-medium">Executive Mode ON</span></>
              : <><ToggleLeft size={18} className="text-slate-400" /><span className="text-slate-400">Executive Mode</span></>
            }
          </button>
        </div>

        {/* Persona card */}
        <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 flex flex-wrap gap-6">
          <div>
            <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Demo Persona</div>
            <div className="text-white font-semibold">{PERSONA.name}</div>
            <div className="text-slate-400 text-sm">{PERSONA.role} · {PERSONA.company}</div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Critical Risk Signal</div>
            <div className="text-amber-300 text-sm font-medium">{PERSONA.criticalRisk}</div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Golden Thread</div>
            <div className="text-slate-300 text-sm italic">"{PERSONA.goldenThread}"</div>
          </div>
        </div>

        {/* Stat boxes */}
        <div className="mt-4 grid grid-cols-4 gap-3">
          {[
            { label: 'Acts', value: ACTS.length.toString() },
            { label: 'Total Steps', value: ACTS.reduce((s, a) => s + a.steps.length, 0).toString() },
            { label: 'Strategies', value: '2' },
            { label: 'Deployments', value: '2' },
          ].map(stat => (
            <div key={stat.label} className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-center">
              <div className="text-xl font-bold text-white">{stat.value}</div>
              <div className="text-xs text-slate-400 mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Old World vs AI World ───────────────────────────────────────────── */}
      <div className="px-8 mt-6">
        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Old World vs. AML Demo World</div>
        <div className="rounded-xl border border-slate-700 overflow-hidden">
          <div className="grid grid-cols-2">
            <div className="px-4 py-2 bg-red-950/40 text-xs font-bold text-red-400 uppercase tracking-wider">Without This Demo</div>
            <div className="px-4 py-2 bg-emerald-950/40 text-xs font-bold text-emerald-400 uppercase tracking-wider">With AML Predict-Proba Demo</div>
          </div>
          {COMPARISONS.map((row, i) => (
            <div key={i} className={`grid grid-cols-2 ${i % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800/50'}`}>
              <div className="px-4 py-3 text-xs text-red-300/80 border-r border-slate-700">{row.old}</div>
              <div className="px-4 py-3 text-xs text-emerald-300/80">{row.ai}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Act Tabs ────────────────────────────────────────────────────────── */}
      <div className="px-8 mt-8">
        <div className="flex gap-1 overflow-x-auto pb-1">
          {ACTS.map((a, idx) => {
            const AIcon = a.Icon
            return (
              <button
                key={a.n}
                onClick={() => switchAct(idx)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap transition-colors ${
                  activeAct === idx ? a.colors.tabActive : a.colors.tabInactive + ' border-transparent'
                }`}
              >
                <AIcon size={14} />
                <span>Act {a.n}: {a.label}</span>
                <span className="text-xs opacity-60">{a.duration}</span>
              </button>
            )
          })}
        </div>

        {/* Act overview */}
        <div className={`mt-3 rounded-lg border ${c.border} ${c.bg} px-4 py-3`}>
          <div className={`text-xs font-bold ${c.text} mb-1`}>Act {act.n}: {act.subtitle}</div>
          <p className="text-slate-400 text-sm">{act.overview}</p>
        </div>
      </div>

      {/* ── Act Content ─────────────────────────────────────────────────────── */}
      <div className="px-8 mt-4 grid grid-cols-[200px_1fr] gap-4">
        {/* Step sidebar */}
        <div className="space-y-1">
          {act.steps.map((s, idx) => (
            <button
              key={s.id}
              onClick={() => setActiveStep(idx)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors ${
                activeStep === idx
                  ? `${c.bg} ${c.border} border ${c.text} font-semibold`
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className={`inline-block w-5 h-5 rounded-full text-center text-[10px] leading-5 font-bold mr-2 ${c.dot}`} style={{ color: '#0f172a' }}>
                {idx + 1}
              </span>
              {s.title}
            </button>
          ))}
        </div>

        {/* Step detail */}
        <div className="rounded-xl border border-slate-700 bg-slate-900 p-6 space-y-5">
          {/* Step header */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${c.badge}`}>
                  Step {activeStep + 1} of {act.steps.length}
                </span>
                {step.isGate && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-orange-900 text-orange-200 border border-orange-700">
                    HUMAN GATE
                  </span>
                )}
              </div>
              <h2 className="text-lg font-semibold text-white">{step.title}</h2>
            </div>
          </div>

          {/* uiNav */}
          {step.uiNav && (
            <div className="rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2.5">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-2">UI Navigation</span>
              <span className="text-sm text-slate-200">{step.uiNav}</span>
            </div>
          )}

          {/* Story */}
          <p className="text-slate-300 text-sm leading-relaxed">{step.story}</p>

          {/* Agents — hidden in exec mode */}
          {!execMode && step.agents && (
            <div>
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Services Involved</div>
              <div className="flex flex-wrap gap-2">
                {step.agents.map((a, i) => (
                  <div key={i} className="rounded-lg border border-violet-500/30 bg-violet-950/40 px-3 py-2 text-xs">
                    <div className="text-violet-200 font-semibold">{a.name}</div>
                    <div className="text-violet-400/70 mt-0.5">{a.model}</div>
                    <div className="text-slate-500 font-mono mt-0.5">{a.file}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Output snippet — hidden in exec mode */}
          {!execMode && step.outputSnippet && (
            <div>
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Example Output</div>
              <pre className={`rounded-lg bg-slate-950 border border-slate-700 p-4 text-xs font-mono overflow-x-auto leading-relaxed ${c.outputText}`}>
                {step.outputSnippet}
              </pre>
            </div>
          )}

          {/* Business point */}
          {step.businessPoint && (
            <div className={`rounded-lg border ${c.bizBg} px-4 py-3`}>
              <div className={`text-xs font-bold ${c.text} uppercase tracking-wider mb-1`}>Business Impact</div>
              <p className="text-slate-300 text-sm">{step.businessPoint}</p>
            </div>
          )}

          {/* Highlights */}
          {step.highlights && (
            <div>
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">UI Elements to Highlight</div>
              <ul className="space-y-1">
                {step.highlights.map((h, i) => (
                  <li key={i} className="flex gap-2 text-xs text-slate-300">
                    <span className={`shrink-0 w-1.5 h-1.5 rounded-full mt-1.5 ${c.dot}`} />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Gate card */}
          {step.isGate && step.gateLabel && (
            <div className="rounded-lg border border-orange-500/40 bg-orange-950/30 px-4 py-3">
              <div className="text-xs font-bold text-orange-400 uppercase tracking-wider mb-1">Human Gate</div>
              <p className="text-orange-200 text-sm">{step.gateLabel}</p>
            </div>
          )}

          {/* Prev / Next */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-700/50">
            <button
              onClick={() => goStep(-1)}
              disabled={activeStep === 0}
              className="flex items-center gap-1 text-xs text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={14} />
              Previous step
            </button>
            <span className="text-xs text-slate-500">{activeStep + 1} / {act.steps.length}</span>
            <button
              onClick={() => goStep(1)}
              disabled={activeStep === act.steps.length - 1}
              className="flex items-center gap-1 text-xs text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              Next step
              <ChevRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
