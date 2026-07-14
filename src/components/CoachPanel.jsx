import { LABELS } from '../lib/classify.js'

// Live feedback for a single move: its grade, the win-chance swing, and a
// plain-English impact explanation. Does not propose alternative moves.
export default function CoachPanel({ coach, status, title, emptyText = 'Your move.' }) {
  // Nothing graded yet for this move.
  if (!coach || !coach.label) {
    return (
      <div className="coach">
        <div className="coach-head"><span className="coach-title">{title}</span></div>
        <div className="coach-pending">
          {status === 'thinking' ? (
            <span className="loading-engine"><span className="dotpulse" /> Bot is thinking…</span>
          ) : status === 'analyzing' ? (
            <span className="loading-engine"><span className="dotpulse" /> Analyzing your move…</span>
          ) : (
            <span className="detail">{emptyText}</span>
          )}
        </div>
      </div>
    )
  }

  const meta = LABELS[coach.label] || {}
  const drop = (coach.winBefore ?? 0) - (coach.winAfter ?? 0)
  const swingColor = drop >= 10 ? 'var(--bad)' : drop >= 5 ? 'var(--warn)' : 'var(--good)'

  return (
    <div className="coach">
      <div className="coach-head">
        <span className="coach-title">{title}</span>
        <span className="badge" style={{ background: meta.color }}>{meta.name}</span>
      </div>

      {coach.winBefore != null && (
        <div className="win-swing">
          <span>Win chance</span>
          <b>{coach.winBefore}%</b>
          <span className="arrow" style={{ color: swingColor }}>→</span>
          <b style={{ color: swingColor }}>{coach.winAfter}%</b>
        </div>
      )}

      {coach.explanation?.length > 0 && (
        <ul className="coach-explain">
          {coach.explanation.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
