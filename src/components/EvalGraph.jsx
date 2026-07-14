import { winPct } from '../lib/classify.js'

// Area chart of the evaluation over the game (white perspective), clickable.
export default function EvalGraph({ series, current, onPick }) {
  const W = 300
  const H = 90
  const n = series.length
  if (n < 2) return <svg className="eval-graph" viewBox={`0 0 ${W} ${H}`} />

  const x = (i) => (i / (n - 1)) * W
  const y = (cp) => H - (winPct(cp) / 100) * H // higher white% = higher up

  let path = `M0 ${H} L0 ${y(series[0])}`
  for (let i = 1; i < n; i++) path += ` L${x(i)} ${y(series[i])}`
  path += ` L${W} ${H} Z`

  let line = `M0 ${y(series[0])}`
  for (let i = 1; i < n; i++) line += ` L${x(i)} ${y(series[i])}`

  return (
    <svg
      className="eval-graph"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const frac = (e.clientX - rect.left) / rect.width
        onPick?.(Math.round(frac * (n - 1)))
      }}
      style={{ cursor: 'pointer' }}
    >
      <rect x="0" y="0" width={W} height={H} fill="#1b1a17" />
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="#3a3934" strokeDasharray="3 3" />
      <path d={path} fill="rgba(233,230,221,0.25)" />
      <path d={line} fill="none" stroke="#e9e6dd" strokeWidth="1.5" />
      <line x1={x(current)} y1="0" x2={x(current)} y2={H} stroke="#7aa2f7" strokeWidth="1.5" />
    </svg>
  )
}
