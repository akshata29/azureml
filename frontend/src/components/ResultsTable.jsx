export default function ResultsTable({ predictions, showProba }) {
  if (!predictions?.length) return <div className="empty-state">No predictions yet</div>

  return (
    <div className="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>Customer ID</th>
            <th>Label</th>
            {showProba && <th>P(Churn)</th>}
            {showProba && <th>P(Retained)</th>}
            {!showProba && <th>P(Churn)</th>}
          </tr>
        </thead>
        <tbody>
          {predictions.map((p, i) => (
            <tr key={i}>
              <td className="cell-id">{p.CustomerId}</td>
              <td>
                <span className={p.predicted_label === 1 ? 'cell-churn' : 'cell-retained'}>
                  {p.predicted_label_text}
                </span>
              </td>
              {showProba ? (
                <>
                  <td>
                    <ProbBar value={p.probability_churn} color="var(--red)" />
                  </td>
                  <td>
                    <ProbBar value={p.probability_retained} color="var(--green)" />
                  </td>
                </>
              ) : (
                <td className="cell-null">
                  {p.probability_churn === null || p.probability_churn === undefined
                    ? 'null — not available'
                    : p.probability_churn}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ProbBar({ value, color }) {
  if (value === null || value === undefined) {
    return <span className="cell-null">null</span>
  }
  const pct = Math.round(value * 100)
  return (
    <div className="prob-cell">
      <span className="prob-value" style={{ color }}>{(value * 100).toFixed(1)}%</span>
      <div className="prob-track">
        <div className="prob-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  )
}
