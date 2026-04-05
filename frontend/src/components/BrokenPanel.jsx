import { useState } from 'react'
import { api } from '../api/client'
import ResultsTable from './ResultsTable'

export default function BrokenPanel({ customers, modelCached }) {
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function run() {
    if (!customers.length) return
    setLoading(true)
    setError(null)
    try {
      const data = await api.predictBroken(customers)
      setResult(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="card">
      <div className="card-header broken">
        <span>❌</span> Broken — <code style={{ fontWeight: 400, fontSize: '0.82rem' }}>mlflow.pyfunc.load_model()</code>
      </div>

      <div className="card-body">
        {/* Code snippet */}
        <div className="card-section">
          <div className="section-label">Scoring script (broken)</div>
          <div className="code-block">
<span className="c-comment"># init() in batch_score_broken.py</span>
<span className="c-keyword">def</span> <span className="c-fn">init</span>():
    model_path = os.path.join(model_dir, <span className="c-string">"model"</span>)

    <span className="c-comment"># Loads python_function flavor → PyFuncModel</span>
    _model = mlflow.pyfunc.<span className="c-error">load_model</span>(model_path)

<span className="c-keyword">def</span> <span className="c-fn">run</span>(mini_batch):
    labels = _model.<span className="c-fn">predict</span>(features)     <span className="c-comment"># works</span>
    probas = _model.<span className="c-error">predict_proba</span>(features) <span className="c-comment"># AttributeError!</span>
</div>
        </div>

        {/* Run button */}
        <div className="card-section">
          <button
            className="btn btn-broken"
            onClick={run}
            disabled={loading || !modelCached || !customers.length}
          >
            {loading ? <><span className="spinner" /> Running…</> : '▶ Run (Broken Path)'}
          </button>
          {!customers.length && <span className="error-text" style={{ marginLeft: 10 }}>Load sample data first</span>}
          {error && <div className="explain-box broken" style={{ marginTop: 10 }}>{error}</div>}
        </div>

        {/* Results */}
        {result && (
          <>
            <div className="card-section">
              <div className="section-label">Predictions</div>
              <ResultsTable predictions={result.predictions} showProba={false} />
              <div className="explain-box broken">
                {result.explanation}
              </div>
            </div>

            {/* Attempt details */}
            <div className="card-section">
              <div className="section-label">predict_proba() attempts</div>
              <div className="attempt-list">
                {result.attempts.map((a, i) => (
                  <div key={i} className={`attempt-item ${a.success ? 'pass' : 'fail'}`}>
                    <div className="attempt-code">{a.code}</div>
                    {a.success
                      ? <div className="attempt-ok">✓ Returned {a.result_type}</div>
                      : <div className="attempt-error">{a.error}</div>
                    }
                  </div>
                ))}
              </div>
            </div>

            {/* Model type */}
            <div className="card-section">
              <div className="section-label">Model object type</div>
              <span className="badge badge-warn">{result.model_type}</span>
              &nbsp;
              <span style={{ fontSize: '0.78rem', color: 'var(--gray-500)' }}>
                — only exposes .predict()
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
