import { useState } from 'react'
import { api } from '../api/client'
import ResultsTable from './ResultsTable'

export default function FixedPanel({ customers, modelCached }) {
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function run() {
    if (!customers.length) return
    setLoading(true)
    setError(null)
    try {
      const data = await api.predictFixed(customers)
      setResult(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="card">
      <div className="card-header fixed">
        <span>✅</span> Fixed — <code style={{ fontWeight: 400, fontSize: '0.82rem' }}>mlflow.sklearn.load_model()</code>
      </div>

      <div className="card-body">
        {/* Code snippet */}
        <div className="card-section">
          <div className="section-label">Scoring script (fixed)</div>
          <div className="code-block">
<span className="c-comment"># init() in batch_score_fixed.py</span>
<span className="c-keyword">def</span> <span className="c-fn">init</span>():
    model_path = os.path.join(model_dir, <span className="c-string">"model"</span>)

    <span className="c-comment"># Loads sklearn flavor → raw sklearn Pipeline</span>
    _model = mlflow.sklearn.<span className="c-fix">load_model</span>(model_path)  <span className="c-comment"># &lt;-- the fix</span>

<span className="c-keyword">def</span> <span className="c-fn">run</span>(mini_batch):
    labels = _model.<span className="c-fn">predict</span>(features)       <span className="c-comment"># works</span>
    probas = _model.<span className="c-fix">predict_proba</span>(features)  <span className="c-comment"># works! shape (n,2)</span>
    prob_churn = probas[:, <span className="c-string">1</span>]              <span className="c-comment"># P(churned=1)</span>
</div>
        </div>

        {/* Run button */}
        <div className="card-section">
          <button
            className="btn btn-fixed"
            onClick={run}
            disabled={loading || !modelCached || !customers.length}
          >
            {loading ? <><span className="spinner" /> Running…</> : '▶ Run (Fixed Path)'}
          </button>
          {!customers.length && <span className="error-text" style={{ marginLeft: 10 }}>Load sample data first</span>}
          {error && <div className="explain-box broken" style={{ marginTop: 10 }}>{error}</div>}
        </div>

        {/* Results */}
        {result && (
          <>
            <div className="card-section">
              <div className="section-label">Predictions with probability</div>
              <ResultsTable predictions={result.predictions} showProba={true} />
              <div className="explain-box fixed">
                {result.explanation}
              </div>
            </div>

            {/* Model type */}
            <div className="card-section">
              <div className="section-label">Model object type</div>
              <span className="badge badge-ok">{result.model_type}</span>
              &nbsp;
              <span style={{ fontSize: '0.78rem', color: 'var(--gray-500)' }}>
                — full sklearn API available
              </span>
              {result.model_classes && (
                <span style={{ marginLeft: 8, fontSize: '0.75rem', color: 'var(--gray-500)' }}>
                  classes: [{result.model_classes.join(', ')}]
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
