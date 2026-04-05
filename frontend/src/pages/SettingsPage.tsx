import { useState } from 'react'
import { Search, Lock, Zap, GitBranch, ChevronDown, ChevronUp } from 'lucide-react'

// ── Types ──────────────────────────────────────────────────────────────────────
type AgentCategory = string

interface AgentDef {
  id: string
  name: string
  foundryName: string
  category: AgentCategory
  model: string
  usesBing: boolean
  humanInLoop: boolean
  icon: React.ElementType
  purpose: string
  systemPrompt: string
}

// ── Strategy registry data ─────────────────────────────────────────────────────
// The two MLflow loading strategies are modelled as "agents" per the registry schema.
// systemPrompt holds the actual scoring script code (init + run functions).
const AGENTS: AgentDef[] = [
  {
    id: 'strategy_pyfunc',
    name: 'PyFunc Model Strategy',
    foundryName: 'mlflow.pyfunc',
    category: 'Inference Strategy',
    model: 'GradientBoostingClassifier via PyFuncModel',
    usesBing: false,
    humanInLoop: false,
    icon: Zap,
    purpose:
      'Loads the registered MLflow model using mlflow.pyfunc.load_model(), selecting the python_function flavor from the MLmodel manifest. ' +
      'Returns a PyFuncModel wrapper object that exposes only the .predict() method. ' +
      'Used to reproduce the predict_proba() AttributeError that affects customer Azure ML batch deployments, demonstrating that all three common workarounds fail.',
    systemPrompt: `# batch_score_broken.py
# BROKEN batch scoring script — deployed to churn-deploy-broken
# Exactly reproduces the customer scenario.

import os, logging, mlflow, pandas as pd

logger = logging.getLogger(__name__)
_model = None

FEATURE_COLS = [
    "age", "tenure_months", "monthly_charges", "num_products",
    "has_internet", "has_phone", "contract_type",
    "support_tickets", "total_charges",
]

def init():
    global _model
    model_dir = os.environ.get("AZUREML_MODEL_DIR", ".")
    model_path = os.path.join(model_dir, "model")

    # Loads python_function flavor -> returns PyFuncModel
    # PyFuncModel.predict() works but predict_proba() does NOT exist
    _model = mlflow.pyfunc.load_model(model_path)   # <-- the bug

    logger.info(f"Loaded type: {type(_model).__name__}")
    logger.info(f"Has predict_proba: {hasattr(_model, 'predict_proba')}")  # False

def run(mini_batch):
    results = []
    for file_path in mini_batch:
        df = pd.read_parquet(file_path) if str(file_path).endswith(".parquet") else pd.read_csv(file_path)
        customer_ids = df["CustomerId"] if "CustomerId" in df.columns else pd.RangeIndex(len(df))
        features = df[[c for c in FEATURE_COLS if c in df.columns]]

        labels = _model.predict(features)          # works: returns [0, 1, 0, ...]
        probability_churn = [None] * len(labels)   # always null
        error_log = []

        # Attempt 1 — direct predict_proba
        try:
            probas = _model.predict_proba(features)
            probability_churn = probas[:, 1].tolist()
        except AttributeError as e:
            error_log.append(f"predict_proba(): {e}")

        # Attempt 2 — get_raw_model() (not a real MLflow API)
        if probability_churn[0] is None:
            try:
                probas = _model.get_raw_model().predict_proba(features)
                probability_churn = probas[:, 1].tolist()
            except AttributeError as e:
                error_log.append(f"get_raw_model(): {e}")

        # Attempt 3 — unwrap_python_model()
        if probability_churn[0] is None:
            try:
                probas = _model.unwrap_python_model().predict_proba(features)
                probability_churn = probas[:, 1].tolist()
            except AttributeError as e:
                error_log.append(f"unwrap_python_model(): {e}")

        result = pd.DataFrame({
            "CustomerId":        customer_ids.values,
            "predicted_label":   labels.astype(int),
            "probability_churn": probability_churn,   # all None
            "proba_error":       error_log[0] if error_log else None,
        })
        results.append(result)
    return pd.concat(results, ignore_index=True)`,
  },
  {
    id: 'strategy_sklearn',
    name: 'SKLearn Model Strategy',
    foundryName: 'mlflow.sklearn',
    category: 'Inference Strategy',
    model: 'GradientBoostingClassifier via sklearn Pipeline',
    usesBing: false,
    humanInLoop: false,
    icon: GitBranch,
    purpose:
      'Loads the registered MLflow model using mlflow.sklearn.load_model(), selecting the sklearn flavor from the MLmodel manifest. ' +
      'Returns the raw sklearn Pipeline (ColumnTransformer + GradientBoostingClassifier), which exposes the full sklearn API including predict_proba(). ' +
      'This is the one-line fix: replacing mlflow.pyfunc.load_model() with mlflow.sklearn.load_model() in the scoring script\'s init() function restores probability output for every record.',
    systemPrompt: `# batch_score_fixed.py
# FIXED batch scoring script — deployed to churn-deploy-fixed
#
# The single change that resolves the issue:
#   BEFORE (broken): mlflow.pyfunc.load_model(model_path)
#   AFTER  (fixed):  mlflow.sklearn.load_model(model_path)  <-- one line
#
# mlflow.sklearn.load_model() reads the 'sklearn' flavor from the MLmodel
# manifest and returns the raw sklearn Pipeline. The Pipeline's final estimator
# (GradientBoostingClassifier) has predict_proba(), so probability scores
# are available for every prediction.

import os, logging
import mlflow.sklearn
import pandas as pd

logger = logging.getLogger(__name__)
_model = None

FEATURE_COLS = [
    "age", "tenure_months", "monthly_charges", "num_products",
    "has_internet", "has_phone", "contract_type",
    "support_tickets", "total_charges",
]

def init():
    global _model
    model_dir = os.environ.get("AZUREML_MODEL_DIR", ".")
    model_path = os.path.join(model_dir, "model")

    # KEY CHANGE: load the sklearn flavor, not the pyfunc wrapper
    # Returns the actual sklearn Pipeline with full API access
    _model = mlflow.sklearn.load_model(model_path)   # <-- the fix

    logger.info(f"Loaded type: {type(_model).__name__}")   # Pipeline
    logger.info(f"Has predict_proba: {hasattr(_model, 'predict_proba')}")  # True
    logger.info(f"Classes: {_model.classes_.tolist()}")    # [0, 1]

def run(mini_batch):
    results = []
    for file_path in mini_batch:
        df = pd.read_parquet(file_path) if str(file_path).endswith(".parquet") else pd.read_csv(file_path)
        customer_ids = df["CustomerId"] if "CustomerId" in df.columns else pd.RangeIndex(len(df))
        features = df[[c for c in FEATURE_COLS if c in df.columns]]

        labels = _model.predict(features)            # works: [0, 1, 0, ...]
        probas = _model.predict_proba(features)      # works! shape (n, 2)
        prob_churn = probas[:, 1]                    # P(churned=1)

        result = pd.DataFrame({
            "CustomerId":           customer_ids.values,
            "predicted_label":      labels.astype(int),
            "probability_churn":    prob_churn.round(4),
            "probability_retained": (1.0 - prob_churn).round(4),
        })
        results.append(result)
        logger.info(f"Scored {len(result)} records — proba range: "
                    f"[{prob_churn.min():.3f}, {prob_churn.max():.3f}]")
    return pd.concat(results, ignore_index=True)`,
  },
]

const CATEGORIES = [...new Set(AGENTS.map(a => a.category))]

// ── SettingsPage ───────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const [search,   setSearch]   = useState<string>('')
  const [selected, setSelected] = useState<string | null>(AGENTS[0].id)
  const [promptExpanded, setPromptExpanded] = useState<boolean>(false)

  const filtered = AGENTS.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase())
  )

  const agent = selected ? AGENTS.find(a => a.id === selected) ?? null : null
  const AgentIcon = agent?.icon ?? Zap

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-16" style={{ fontFamily: 'system-ui, sans-serif' }}>
      {/* Header */}
      <div className="px-8 pt-8 pb-6">
        <div className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">Configuration</div>
        <h1 className="text-3xl font-bold text-white">Settings · Model Strategy Registry</h1>
        <p className="text-slate-400 text-sm mt-1">
          {AGENTS.length} strategies · MLflow 2.11 · mlflow.pyfunc + mlflow.sklearn
        </p>
      </div>

      <div className="px-8 flex gap-5">
        {/* ── Sidebar ── */}
        <div className="w-72 shrink-0 space-y-4">
          {/* Search */}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search strategies…"
              className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-slate-500"
            />
          </div>

          {/* Agent list grouped by category */}
          {CATEGORIES.map(cat => {
            const catAgents = filtered.filter(a => a.category === cat)
            if (catAgents.length === 0) return null
            return (
              <div key={cat}>
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 px-1">{cat}</div>
                <div className="space-y-1">
                  {catAgents.map(a => {
                    const Icon = a.icon
                    const isSelected = selected === a.id
                    const dotColor = a.id === 'strategy_sklearn' ? 'bg-emerald-400' : 'bg-red-400'
                    return (
                      <button
                        key={a.id}
                        onClick={() => { setSelected(a.id); setPromptExpanded(false) }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${
                          isSelected
                            ? 'bg-slate-700 border border-slate-600'
                            : 'hover:bg-slate-800 border border-transparent'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                        <Icon size={14} className={isSelected ? 'text-slate-200' : 'text-slate-400'} />
                        <div className="flex-1 min-w-0">
                          <div className={`text-xs font-medium truncate ${isSelected ? 'text-slate-100' : 'text-slate-300'}`}>
                            {a.name}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate font-mono">{a.foundryName}</div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {/* ── Detail panel ── */}
        {agent ? (
          <div className="flex-1 min-w-0 rounded-xl border border-slate-700 bg-slate-900 p-6 space-y-6">
            {/* Agent header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${agent.id === 'strategy_sklearn' ? 'bg-emerald-900/40' : 'bg-red-900/40'}`}>
                  <AgentIcon size={20} className={agent.id === 'strategy_sklearn' ? 'text-emerald-400' : 'text-red-400'} />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">{agent.name}</h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs bg-slate-700 text-slate-300 rounded-full px-2 py-0.5">{agent.category}</span>
                    <span className="flex items-center gap-1 text-xs bg-slate-800 border border-slate-600 text-slate-400 rounded-full px-2 py-0.5">
                      <Lock size={10} />
                      Read-only
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Stat cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-3">
                <div className="flex items-center gap-1.5 mb-1">
                  <Lock size={10} className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Model</span>
                </div>
                <div className="text-sm text-slate-200 font-medium truncate">{agent.model.split(' via ')[1] ?? agent.model}</div>
              </div>
              <div className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-3">
                <div className="flex items-center gap-1.5 mb-1">
                  <Lock size={10} className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Bing Grounding</span>
                </div>
                <div className={`text-sm font-medium ${agent.usesBing ? 'text-teal-400' : 'text-slate-400'}`}>
                  {agent.usesBing ? 'Enabled' : 'Disabled'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-3">
                <div className="flex items-center gap-1.5 mb-1">
                  <Lock size={10} className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Human Gate</span>
                </div>
                <div className={`text-sm font-medium ${agent.humanInLoop ? 'text-orange-400' : 'text-slate-400'}`}>
                  {agent.humanInLoop ? 'Required' : 'Autonomous'}
                </div>
              </div>
            </div>

            {/* Identifiers */}
            <div>
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Identifiers</div>
              <div className="rounded-lg border border-slate-700 bg-slate-800 divide-y divide-slate-700">
                {[
                  { label: 'Strategy ID', value: agent.id },
                  { label: 'Load Function', value: agent.foundryName },
                  { label: 'Category', value: agent.category },
                ].map(row => (
                  <div key={row.label} className="flex items-center px-4 py-2.5 gap-4">
                    <div className="w-32 shrink-0 flex items-center gap-1.5">
                      <Lock size={10} className="text-slate-600" />
                      <span className="text-xs text-slate-500">{row.label}</span>
                    </div>
                    <span className="text-xs font-mono text-slate-200">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Purpose */}
            <div>
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Purpose</div>
              <p className="text-slate-300 text-sm leading-relaxed">{agent.purpose}</p>
            </div>

            {/* System Prompt / Scoring Script */}
            <div>
              <button
                onClick={() => setPromptExpanded(v => !v)}
                className="flex items-center justify-between w-full mb-2"
              >
                <div className="flex items-center gap-2">
                  <Lock size={12} className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Scoring Script</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  {promptExpanded ? <><ChevronUp size={12} /> Collapse</> : <><ChevronDown size={12} /> Expand</>}
                </div>
              </button>
              <div
                className={`rounded-lg border border-slate-700 bg-slate-950 overflow-hidden transition-all ${
                  promptExpanded ? '' : 'max-h-48'
                }`}
                style={{ position: 'relative' }}
              >
                <pre className="p-4 text-xs font-mono text-slate-300 leading-relaxed overflow-x-auto whitespace-pre-wrap">
                  {agent.systemPrompt}
                </pre>
                {!promptExpanded && (
                  <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-slate-950 to-transparent pointer-events-none" />
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-600 text-sm">
            Select a strategy to view details
          </div>
        )}
      </div>
    </div>
  )
}
