import { useState } from 'react'
import { api } from '../api/client'

export default function ModelInfoPanel({ modelInfo, onDownload, downloading }) {
  const [localInfo, setLocalInfo] = useState(modelInfo)
  const info = localInfo || modelInfo

  async function handleDownload() {
    const result = await onDownload()
    if (result) {
      const updated = await api.getModelInfo()
      setLocalInfo(updated)
    }
  }

  const flavors = info?.mlmodel?.flavors || {}
  const hasSKLearn = 'sklearn' in flavors
  const hasPyfunc  = 'python_function' in flavors

  return (
    <div>
      {/* Download / status card */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header neutral">📦 MLmodel File — Registered Flavors</div>
        <div className="card-body">
          <div className="explain-box info" style={{ marginBottom: 16 }}>
            When you log a model with <code>mlflow.sklearn.log_model()</code>, MLflow writes
            an <strong>MLmodel</strong> manifest that registers <em>two flavors</em>:{' '}
            <code>sklearn</code> (the raw Pipeline) and <code>python_function</code> (the
            PyFuncModel wrapper). The flavor you choose at load time determines whether{' '}
            <code>predict_proba()</code> is available.
          </div>

          <div className="info-grid">
            <span className="info-key">Model name</span>
            <span className="info-val">{info?.model_name ?? '—'}</span>
            <span className="info-key">Version</span>
            <span className="info-val">{info?.model_version ?? '—'}</span>
            <span className="info-key">Cache path</span>
            <span className="info-val">{info?.cache_path ?? 'not downloaded'}</span>
          </div>

          {info?.cached ? (
            <>
              <div className="section-label" style={{ marginBottom: 8 }}>Flavors in this model</div>
              <div className="flavor-tags">
                {Object.keys(flavors).map(f => (
                  <span
                    key={f}
                    className={`flavor-tag ${f === 'sklearn' ? 'flavor-sklearn' : f === 'python_function' ? 'flavor-pyfunc' : 'flavor-other'}`}
                  >
                    {f}
                  </span>
                ))}
              </div>

              {/* Diagnosis */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 16 }}>
                <div className={`explain-box ${hasPyfunc ? 'broken' : 'info'}`}>
                  <strong>python_function flavor</strong><br />
                  {hasPyfunc
                    ? 'Present ✓ — mlflow.pyfunc.load_model() will use this. predict_proba() NOT available on the resulting PyFuncModel.'
                    : 'Not registered in this model.'}
                </div>
                <div className={`explain-box ${hasSKLearn ? 'info' : 'broken'}`}>
                  <strong>sklearn flavor</strong><br />
                  {hasSKLearn
                    ? 'Present ✓ — mlflow.sklearn.load_model() will use this. predict_proba() IS available on the resulting Pipeline.'
                    : 'Not registered — model was NOT logged with mlflow.sklearn. This is why probability cannot be recovered.'}
                </div>
              </div>
            </>
          ) : (
            <div style={{ marginTop: 12 }}>
              <button className="btn btn-primary" onClick={handleDownload} disabled={downloading}>
                {downloading
                  ? <><span className="spinner" /> Downloading from Azure ML…</>
                  : '⬇ Download Model to Inspect MLmodel'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Raw YAML */}
      {info?.cached && info?.mlmodel && (
        <div className="card">
          <div className="card-header neutral">📄 Raw MLmodel YAML</div>
          <div className="card-body">
            <div className="yaml-viewer">{formatYaml(info.mlmodel)}</div>
          </div>
        </div>
      )}

      {/* Flavor comparison table */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-header neutral">🔄 Flavor Loading Comparison</div>
        <div className="card-body">
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Property</th>
                  <th style={{ color: 'var(--red)' }}>mlflow.pyfunc.load_model()</th>
                  <th style={{ color: 'var(--green)' }}>mlflow.sklearn.load_model()</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Returns type',         'PyFuncModel',              'sklearn Pipeline'],
                  ['.predict(df)',          '✓ always works',           '✓ works'],
                  ['.predict_proba(df)',    '✗ AttributeError',         '✓ works — returns (n, k) array'],
                  ['.classes_',            '✗ not available',          '✓ available'],
                  ['.get_raw_model()',      '✗ not a real MLflow API',  'n/a'],
                  ['.unwrap_python_model()','Returns custom wrapper (may lack predict_proba)', 'n/a'],
                  ['MLflow 2.x params',    'Only if wrapper implements it (not guaranteed)', 'n/a'],
                ].map(([prop, broken, fixed]) => (
                  <tr key={prop}>
                    <td style={{ fontWeight: 500 }}>{prop}</td>
                    <td style={{ color: broken.startsWith('✗') ? 'var(--red)' : broken.startsWith('✓') ? 'var(--green)' : 'var(--gray-700)' }}>
                      {broken}
                    </td>
                    <td style={{ color: fixed.startsWith('✓') ? 'var(--green)' : 'var(--gray-500)' }}>
                      {fixed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

function formatYaml(obj, indent = 0) {
  if (obj === null || obj === undefined) return 'null'
  if (typeof obj === 'string')  return obj
  if (typeof obj === 'number' || typeof obj === 'boolean') return String(obj)
  if (Array.isArray(obj)) {
    return obj.map(v => ' '.repeat(indent) + '- ' + formatYaml(v, indent + 2)).join('\n')
  }
  return Object.entries(obj)
    .map(([k, v]) => {
      const valStr = formatYaml(v, indent + 2)
      const isMultiline = typeof v === 'object' && v !== null
      return ' '.repeat(indent) + k + ':' + (isMultiline ? '\n' + valStr : ' ' + valStr)
    })
    .join('\n')
}
