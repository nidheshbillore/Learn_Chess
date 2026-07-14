import { formatClock } from '../lib/timeControls.js'

export default function Clock({ ms, active, label }) {
  const low = ms < 30000
  return (
    <div className={`clock ${active ? 'active' : ''} ${low ? 'low' : ''}`}>
      <div className="who">{label}</div>
      {formatClock(ms)}
    </div>
  )
}
