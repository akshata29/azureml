import { useState, useEffect } from 'react'
import { api } from '../api/client'

const STATUS_COLORS = {
  Completed:  'badge-ok',
  Running:    'badge-running',
  Failed:     'badge-error',
  Canceled:   'badge-gray',
  NotStarted: 'badge-gray',
}

export default function BatchJobPanel() {
  const [config, setConfig]       = useState(null)
  const [deployments, setDeploys] = useState(null)
  const [jobs, setJobs]           = useState([])   // { jobName, deployment, status, studioUrl }
  const [dataId, setDataId]       = useState('')
  const [submitting, setSubmitting] = useState(null)  // 'broken' | 'fixed' | null
  const [loadError, setLoadError] = useState(null)
  const [outputs, setOutputs]     = useState({})       // { [jobName]: { loading, error, total_rows, rows } }

  useEffect(() => {
    api.getConfig().then(c => {
      setConfig(c)
      setDataId(c.batch_input_data_id || '')
    }).catch(() => {})

    api.listDeployments()
      .then(setDeploys)
      .catch(e => setLoadError(e.message))
  }, [])

  async function submitJob(deploymentKey) {
    const deploymentName = config?.[deploymentKey]
    setSubmitting(deploymentKey)
    try {
      const job = await api.submitBatchJob(deploymentName || null, dataId || null)
      setJobs(prev => [{
        jobName:    job.job_name,
        deployment: job.deployment,
        status:     job.status,
        studioUrl:  job.studio_url,
      }, ...prev])
    } catch (e) {
      alert(`Submit failed: ${e.message}`)
    } finally {
      setSubmitting(null)
    }
  }

  async function loadOutput(jobName) {
    setOutputs(prev => ({ ...prev, [jobName]: { loading: true } }))
    try {
      const data = await api.getJobOutput(jobName)
      setOutputs(prev => ({ ...prev, [jobName]: { loading: false, ...data } }))
    } catch (e) {
      setOutputs(prev => ({ ...prev, [jobName]: { loading: false, error: e.message } }))
    }
  }

  async function refreshStatus(jobName) {
    try {
      const updated = await api.getJobStatus(jobName)
      setJobs(prev => prev.map(j =>
        j.jobName === jobName
          ? { ...j, status: updated.status, studioUrl: updated.studio_url }
          : j
      ))
      // Auto-load output the first time a job reaches Completed
      if (updated.status === 'Completed' && !outputs[jobName]) {
        loadOutput(jobName)
      }
    } catch (e) {
      alert(`Status check failed: ${e.message}`)
    }
  }

  const brokenDeploy = deployments?.deployments?.find(
    d => d.name === config?.batch_deployment_broken
  )
  const fixedDeploy = deployments?.deployments?.find(
    d => d.name === config?.batch_deployment_fixed
  )

  // Most recently loaded output per deployment (jobs list is newest-first)
  const brokenOut = jobs
    .filter(j => j.deployment === config?.batch_deployment_broken && outputs[j.jobName])
    .map(j => outputs[j.jobName])[0] ?? null
  const fixedOut = jobs
    .filter(j => j.deployment === config?.batch_deployment_fixed && outputs[j.jobName])
    .map(j => outputs[j.jobName])[0] ?? null

  return (
    <div>
      {/* Endpoint info */}
      {config && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-header neutral">🔌 Batch Endpoint</div>
          <div className="card-body">
            <div className="info-grid">
              <span className="info-key">Endpoint name</span>
              <span className="info-val">{config.batch_endpoint_name ?? '— (set in .env)'}</span>
              <span className="info-key">Default deploy</span>
              <span className="info-val">{deployments?.default_deployment ?? '—'}</span>
            </div>
            {loadError && (
              <div className="explain-box broken">
                Could not reach Azure ML: {loadError}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Data asset input */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header neutral">📂 Batch Input Data Asset</div>
        <div className="card-body">
          <p style={{ fontSize: '0.82rem', color: 'var(--gray-700)', marginBottom: 10 }}>
            URI of the registered data asset to score. Printed by{' '}
            <code>setup/03_deploy_batch_endpoint.py</code> and stored in{' '}
            <code>BATCH_INPUT_DATA_ID</code> in your .env.
          </p>
          <div className="form-group">
            <label className="form-label">Data Asset ID / URI</label>
            <input
              type="text"
              value={dataId}
              onChange={e => setDataId(e.target.value)}
              placeholder="azureml://subscriptions/.../datastores/.../paths/..."
            />
          </div>
        </div>
      </div>

      {/* Deployment cards */}
      <div className="deploy-cards">
        {/* Broken */}
        <div className="deploy-card broken">
          <h3>❌ Broken Deployment</h3>
          <p>
            Uses <code>batch_score_broken.py</code> —
            loads via <code>mlflow.pyfunc</code>.
            Output CSV will have <strong>null probability_churn</strong> and a proba_error column.
          </p>
          <div style={{ marginBottom: 8, fontSize: '0.78rem', color: 'var(--gray-700)' }}>
            <strong>Name:</strong> {config?.batch_deployment_broken ?? '—'}
          </div>
          <button
            className="btn btn-broken"
            onClick={() => submitJob('batch_deployment_broken')}
            disabled={!!submitting || !dataId}
          >
            {submitting === 'batch_deployment_broken'
              ? <><span className="spinner" /> Submitting…</>
              : '▶ Submit Broken Job'}
          </button>
        </div>

        {/* Fixed */}
        <div className="deploy-card fixed">
          <h3>✅ Fixed Deployment</h3>
          <p>
            Uses <code>batch_score_fixed.py</code> —
            loads via <code>mlflow.sklearn</code>.
            Output CSV includes <strong>probability_churn</strong> for every row.
          </p>
          <div style={{ marginBottom: 8, fontSize: '0.78rem', color: 'var(--gray-700)' }}>
            <strong>Name:</strong> {config?.batch_deployment_fixed ?? '—'}
          </div>
          <button
            className="btn btn-fixed"
            onClick={() => submitJob('batch_deployment_fixed')}
            disabled={!!submitting || !dataId}
          >
            {submitting === 'batch_deployment_fixed'
              ? <><span className="spinner" /> Submitting…</>
              : '▶ Submit Fixed Job'}
          </button>
        </div>
      </div>

      {/* Job history */}
      {jobs.length > 0 && (
        <div className="card">
          <div className="card-header neutral">📋 Submitted Jobs</div>
          <div className="card-body">
            <div className="job-list">
              {jobs.map((j, i) => (
                <div key={i} className="job-item">
                  <div className="job-row">
                    <div className="job-meta">
                      <span className="job-name">{j.jobName}</span>
                      <span className="badge badge-gray">{j.deployment}</span>
                      <span className={`badge ${STATUS_COLORS[j.status] || 'badge-gray'}`}>
                        {j.status}
                      </span>
                    </div>
                    <div className="job-meta">
                      {j.studioUrl && (
                        <a className="studio-link" href={j.studioUrl} target="_blank" rel="noopener noreferrer">
                          Open in Studio ↗
                        </a>
                      )}
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => refreshStatus(j.jobName)}
                      >
                        Refresh
                      </button>
                      {j.status === 'Completed' && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => loadOutput(j.jobName)}
                          disabled={outputs[j.jobName]?.loading}
                        >
                          {outputs[j.jobName]?.loading
                            ? '⏳'
                            : outputs[j.jobName]?.rows
                              ? '↺ Reload'
                              : '📥 Load Output'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* How to compare outputs */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-header neutral">📊 Comparing Output Files</div>
        <div className="card-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>

            {/* ── BROKEN PANEL ── */}
            <div className="explain-box broken">
              <strong>Broken output (predictions.csv)</strong>
              {brokenOut && !brokenOut.rows && (
                <span style={{ marginLeft: 8, fontSize: '0.78rem', color: 'var(--gray-600)' }}>
                  {brokenOut.loading ? '⏳ Loading…' : `⚠ ${brokenOut.error}`}
                </span>
              )}
              {brokenOut?.rows ? (
                <>
                  <span style={{ marginLeft: 8, fontSize: '0.75rem', color: 'var(--gray-600)' }}>
                    {brokenOut.total_rows} rows
                  </span>
                  <br /><br />
                  <span style={{ fontSize: '0.78rem' }}>
                    CustomerId · predicted_label · <strong>probability_churn</strong> · proba_error
                  </span>
                  <div className="code-block" style={{ marginTop: 8, fontSize: '0.72rem' }}>
                    {(brokenOut.rows || []).slice(0, 4).map((row, i) => {
                      const first3 = row.slice(0, 3).join('  ')
                      const last = (row[3] || '').replace(/^"|"$/g, '')
                      const truncLast = last.length > 50 ? last.slice(0, 50) + '\u2026' : last
                      return <div key={i}>{first3}  &quot;{truncLast}&quot;</div>
                    })}
                  </div>
                </>
              ) : (
                !brokenOut && (
                  <>
                    <br /><br />
                    CustomerId, predicted_label,{' '}
                    <strong>probability_churn (null)</strong>, proba_error
                    <div className="code-block" style={{ marginTop: 8, fontSize: '0.72rem', opacity: 0.6 }}>
{`C00042  1  null  "AttributeError: ...
C00107  0  null  "AttributeError: ...`}
                    </div>
                    <div style={{ marginTop: 8, fontSize: '0.72rem', color: 'var(--gray-500)', fontStyle: 'italic' }}>
                      Submit a broken job and click &#34;Load Output&#34; to see live data
                    </div>
                  </>
                )
              )}
            </div>

            {/* ── FIXED PANEL ── */}
            <div className="explain-box fixed">
              <strong>Fixed output (predictions.csv)</strong>
              {fixedOut && !fixedOut.rows && (
                <span style={{ marginLeft: 8, fontSize: '0.78rem', color: 'var(--gray-600)' }}>
                  {fixedOut.loading ? '⏳ Loading…' : `⚠ ${fixedOut.error}`}
                </span>
              )}
              {fixedOut?.rows ? (
                <>
                  <span style={{ marginLeft: 8, fontSize: '0.75rem', color: 'var(--gray-600)' }}>
                    {fixedOut.total_rows} rows
                  </span>
                  <br /><br />
                  <span style={{ fontSize: '0.78rem' }}>
                    CustomerId · predicted_label · <strong>probability_churn</strong> · probability_retained
                  </span>
                  <div className="code-block" style={{ marginTop: 8, fontSize: '0.72rem' }}>
                    {(fixedOut.rows || []).slice(0, 4).map((row, i) => (
                      <div key={i}>{row.join('  ')}</div>
                    ))}
                  </div>
                </>
              ) : (
                !fixedOut && (
                  <>
                    <br /><br />
                    CustomerId, predicted_label,{' '}
                    <strong>probability_churn</strong>, probability_retained
                    <div className="code-block" style={{ marginTop: 8, fontSize: '0.72rem', opacity: 0.6 }}>
{`C00042  1  0.8731  0.1269
C00107  0  0.1204  0.8796`}
                    </div>
                    <div style={{ marginTop: 8, fontSize: '0.72rem', color: 'var(--gray-500)', fontStyle: 'italic' }}>
                      Submit a fixed job and click &#34;Load Output&#34; to see live data
                    </div>
                  </>
                )
              )}
            </div>

          </div>
        </div>
      </div>
    </div>
  )
}
