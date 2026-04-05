import { useState, useEffect } from 'react'
import { api } from './api/client'
import BrokenPanel from './components/BrokenPanel'
import FixedPanel from './components/FixedPanel'
import ModelInfoPanel from './components/ModelInfoPanel'
import BatchJobPanel from './components/BatchJobPanel'

export default function App() {
  const [tab, setTab] = useState('demo')
  const [healthy, setHealthy] = useState(null)
  const [modelInfo, setModelInfo] = useState(null)
  const [customers, setCustomers] = useState([])
  const [loadingSample, setLoadingSample] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState(null)

  useEffect(() => {
    api.health()
      .then(() => setHealthy(true))
      .catch(() => setHealthy(false))

    api.getModelInfo()
      .then(setModelInfo)
      .catch(() => {})
  }, [])

  async function loadSample() {
    setLoadingSample(true)
    try {
      const data = await api.getSampleInput()
      setCustomers(data.customers)
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingSample(false)
    }
  }

  async function downloadModel() {
    setDownloading(true)
    setDownloadError(null)
    try {
      const result = await api.downloadModel()
      const info = await api.getModelInfo()
      setModelInfo(info)
      return result
    } catch (e) {
      setDownloadError(e.message)
    } finally {
      setDownloading(false)
    }
  }

  const modelCached = modelInfo?.cached

  return (
    <div className="app">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="header">
        <div className="header-icon">🔬</div>
        <div>
          <h1>Azure ML · predict_proba Fix Demo</h1>
          <p>
            Same model · Same data · Two loading strategies ·
            One returns probability, one does not
          </p>
        </div>
      </div>

      {/* ── Status bar ──────────────────────────────────────────────────────── */}
      <div className="status-bar">
        <div className="status-item">
          <div className={`status-dot ${healthy === null ? 'dot-unknown' : healthy ? 'dot-ok' : 'dot-error'}`} />
          <span>Backend {healthy === null ? 'checking…' : healthy ? 'connected' : 'unreachable'}</span>
        </div>
        <span className="status-sep">|</span>
        <div className="status-item">
          <div className={`status-dot ${modelCached ? 'dot-ok' : 'dot-unknown'}`} />
          <span>
            Model cache&nbsp;
            {modelCached
              ? `ready · ${modelInfo.model_name} v${modelInfo.model_version}`
              : 'not downloaded'}
          </span>
        </div>
        {modelInfo?.flavors?.length > 0 && (
          <>
            <span className="status-sep">|</span>
            <div className="status-item">
              <span>Flavors:&nbsp;</span>
              {modelInfo.flavors.map(f => (
                <span key={f} className={`badge ${f === 'sklearn' ? 'badge-ok' : 'badge-warn'}`} style={{ marginRight: 4 }}>{f}</span>
              ))}
            </div>
          </>
        )}
        {!modelCached && (
          <>
            <span className="status-sep">|</span>
            <button className="btn btn-primary btn-sm" onClick={downloadModel} disabled={downloading}>
              {downloading ? <><span className="spinner" /> Downloading…</> : '⬇ Download Model from AML'}
            </button>
            {downloadError && <span className="error-text">{downloadError}</span>}
          </>
        )}
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="tabs">
        {[
          { id: 'demo',  label: '⚡ Predict Demo' },
          { id: 'model', label: '📦 Model Info' },
          { id: 'batch', label: '🚀 Batch Jobs' },
        ].map(t => (
          <button
            key={t.id}
            className={`tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Tab: Predict Demo ───────────────────────────────────────────────── */}
      {tab === 'demo' && (
        <>
          {/* Shared input bar */}
          <div className="input-bar">
            <span className="input-bar-label">Input data</span>
            <button className="btn btn-ghost" onClick={loadSample} disabled={loadingSample}>
              {loadingSample ? <><span className="spinner" /> Loading…</> : '📋 Load 5 Sample Customers'}
            </button>
            {customers.length > 0 && (
              <>
                <span className="customer-count">{customers.length} customer{customers.length !== 1 ? 's' : ''} ready</span>
                <button className="btn btn-ghost btn-sm" onClick={() => setCustomers([])}>Clear</button>
              </>
            )}
            {!modelCached && (
              <span className="badge badge-warn">⚠ Download model first to run predictions</span>
            )}
          </div>

          {/* Side-by-side panels */}
          <div className="split">
            <BrokenPanel customers={customers} modelCached={modelCached} />
            <FixedPanel  customers={customers} modelCached={modelCached} />
          </div>
        </>
      )}

      {/* ── Tab: Model Info ─────────────────────────────────────────────────── */}
      {tab === 'model' && (
        <ModelInfoPanel
          modelInfo={modelInfo}
          onDownload={downloadModel}
          downloading={downloading}
        />
      )}

      {/* ── Tab: Batch Jobs ─────────────────────────────────────────────────── */}
      {tab === 'batch' && <BatchJobPanel />}
    </div>
  )
}
