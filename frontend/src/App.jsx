import { useState, useEffect } from 'react'
import { Routes, Route, Link, useLocation } from 'react-router-dom'
import { api } from './api/client'
import BrokenPanel from './components/BrokenPanel'
import FixedPanel from './components/FixedPanel'
import ModelInfoPanel from './components/ModelInfoPanel'
import BatchJobPanel from './components/BatchJobPanel'
import ArchitecturePage from './pages/ArchitecturePage'
import WorkflowPage from './pages/WorkflowPage'
import DemoPage from './pages/DemoPage'
import SettingsPage from './pages/SettingsPage'

// -- Top navigation bar --------------------------------------------------------
function TopNav() {
  const loc = useLocation()
  const isNew = ['/architecture', '/workflow', '/demo', '/settings'].some(p => loc.pathname.startsWith(p))

  const navItems = [
    { to: '/',             label: 'Predict Demo' },
    { to: '/demo',         label: 'Demo Playbook' },
    { to: '/workflow',     label: 'Workflow' },
    { to: '/architecture', label: 'Architecture' },
    { to: '/settings',     label: 'Registry' },
  ]

  return (
    <nav style={{
      background: '#020617',
      borderBottom: '1px solid #1e3a5f',
      display: 'flex',
      alignItems: 'center',
      gap: 0,
      padding: '0 16px',
      height: 44,
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>
      <span style={{ color: '#00b4d8', fontWeight: 700, fontSize: '0.9rem', marginRight: 20 }}>
        AML predict_proba Demo
      </span>
      {navItems.map((item, i) => {
        const active = item.to === '/'
          ? loc.pathname === '/'
          : loc.pathname.startsWith(item.to)
        if (i === 1) {
          // separator before the "explore" group
          return (
            <span key="sep" style={{ color: '#1e3a5f', margin: '0 8px', fontSize: '1.2rem' }}>
              |
              <Link
                to={item.to}
                style={{
                  color: active ? '#00b4d8' : '#6b8aaa',
                  textDecoration: 'none',
                  fontSize: '0.82rem',
                  padding: '0 10px',
                  height: 44,
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderBottom: active ? '2px solid #00b4d8' : '2px solid transparent',
                  fontWeight: active ? 600 : 400,
                }}
              >
                {item.label}
              </Link>
            </span>
          )
        }
        return (
          <Link
            key={item.to}
            to={item.to}
            style={{
              color: active ? '#00b4d8' : '#6b8aaa',
              textDecoration: 'none',
              fontSize: '0.82rem',
              padding: '0 10px',
              height: 44,
              display: 'inline-flex',
              alignItems: 'center',
              borderBottom: active ? '2px solid #00b4d8' : '2px solid transparent',
              fontWeight: active ? 600 : 400,
            }}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}

// -- Original predict-demo content (preserved exactly) -------------------------
function PredictDemoContent() {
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
      {/* -- Header ------------------------------------------------------------ */}
      <div className="header">
        <div className="header-icon">ML</div>
        <div>
          <h1>Azure ML - predict_proba Fix Demo</h1>
          <p>
            Same model / Same data / Two loading strategies /
            One returns probability, one does not
          </p>
        </div>
      </div>

      {/* -- Status bar -------------------------------------------------------- */}
      <div className="status-bar">
        <div className="status-item">
          <div className={`status-dot ${healthy === null ? 'dot-unknown' : healthy ? 'dot-ok' : 'dot-error'}`} />
          <span>Backend {healthy === null ? 'checking...' : healthy ? 'connected' : 'unreachable'}</span>
        </div>
        <span className="status-sep">|</span>
        <div className="status-item">
          <div className={`status-dot ${modelCached ? 'dot-ok' : 'dot-unknown'}`} />
          <span>
            Model cache&nbsp;
            {modelCached
              ? `ready - ${modelInfo.model_name} v${modelInfo.model_version}`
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
              {downloading ? <><span className="spinner" /> Downloading...</> : 'Download Model from AML'}
            </button>
            {downloadError && <span className="error-text">{downloadError}</span>}
          </>
        )}
      </div>

      {/* -- Tabs -------------------------------------------------------------- */}
      <div className="tabs">
        {[
          { id: 'demo',  label: 'Predict Demo' },
          { id: 'model', label: 'Model Info' },
          { id: 'batch', label: 'Batch Jobs' },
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

      {/* -- Tab: Predict Demo ------------------------------------------------- */}
      {tab === 'demo' && (
        <>
          <div className="input-bar">
            <span className="input-bar-label">Input data</span>
            <button className="btn btn-ghost" onClick={loadSample} disabled={loadingSample}>
              {loadingSample ? <><span className="spinner" /> Loading...</> : 'Load 5 Sample Customers'}
            </button>
            {customers.length > 0 && (
              <>
                <span className="customer-count">{customers.length} customer{customers.length !== 1 ? 's' : ''} ready</span>
                <button className="btn btn-ghost btn-sm" onClick={() => setCustomers([])}>Clear</button>
              </>
            )}
            {!modelCached && (
              <span className="badge badge-warn">Download model first to run predictions</span>
            )}
          </div>
          <div className="split">
            <BrokenPanel customers={customers} modelCached={modelCached} />
            <FixedPanel  customers={customers} modelCached={modelCached} />
          </div>
        </>
      )}

      {/* -- Tab: Model Info --------------------------------------------------- */}
      {tab === 'model' && (
        <ModelInfoPanel
          modelInfo={modelInfo}
          onDownload={downloadModel}
          downloading={downloading}
        />
      )}

      {/* -- Tab: Batch Jobs --------------------------------------------------- */}
      {tab === 'batch' && <BatchJobPanel />}
    </div>
  )
}

// -- App router -----------------------------------------------------------------
export default function App() {
  return (
    <>
      <TopNav />
      <Routes>
        <Route path="/"             element={<PredictDemoContent />} />
        <Route path="/demo"         element={<DemoPage />} />
        <Route path="/workflow"     element={<WorkflowPage />} />
        <Route path="/architecture" element={<ArchitecturePage />} />
        <Route path="/settings"     element={<SettingsPage />} />
      </Routes>
    </>
  )

}
