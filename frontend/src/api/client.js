const BASE = import.meta.env.VITE_API_BASE_URL || ''

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.detail || JSON.stringify(data))
  return data
}

export const api = {
  health:          ()           => req('/api/health'),
  getModelInfo:    ()           => req('/api/model/info'),
  getConfig:       ()           => req('/api/model/config'),
  downloadModel:   ()           => req('/api/model/download', { method: 'POST' }),
  getSampleInput:  ()           => req('/api/model/sample-input'),
  predictBroken:   (customers)  => req('/api/broken/predict',  { method: 'POST', body: JSON.stringify({ customers }) }),
  predictFixed:    (customers)  => req('/api/fixed/predict',   { method: 'POST', body: JSON.stringify({ customers }) }),
  submitBatchJob:  (deployment, dataId) =>
    req('/api/batch/submit', {
      method: 'POST',
      body: JSON.stringify({ deployment_name: deployment, data_asset_id: dataId }),
    }),
  getJobStatus:    (jobName)          => req(`/api/batch/status/${jobName}`),
  getJobOutput:    (jobName, n = 10)  => req(`/api/batch/output/${jobName}?max_rows=${n}`),
  listDeployments: ()                => req('/api/batch/deployments'),
}
