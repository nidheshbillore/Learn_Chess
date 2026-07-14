import { winPct } from '../lib/classify.js'

// Vertical eval bar. evalWhite is centipawns from White's perspective.
export default function EvalBar({ evalWhite, orientation = 'white' }) {
  const pct = winPct(evalWhite) // White win% 0-100
  const whiteHeight = orientation === 'white' ? pct : 100 - pct
  const big = Math.abs(evalWhite) >= 100000 - 1000
  const label = big
    ? `M${Math.abs(100000 - Math.abs(evalWhite))}`
    : (evalWhite / 100).toFixed(1)
  const whiteOnTop = orientation === 'black'
  return (
    <div className="eval-bar" title={`Eval: ${label}`}>
      <div className="white-fill" style={{ height: `${whiteHeight}%` }} />
      <div className={`num ${whiteOnTop ? 'top' : ''}`}>{evalWhite >= 0 ? label : ''}</div>
      <div className={`num ${whiteOnTop ? '' : 'top'}`}>{evalWhite < 0 ? `-${label.replace('-', '')}` : ''}</div>
    </div>
  )
}
