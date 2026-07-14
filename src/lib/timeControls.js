// Time controls. base = seconds on the clock, inc = increment per move (sec).
export const TIME_CONTROLS = {
  blitz: { key: 'blitz', name: 'Blitz', base: 5 * 60, inc: 0, blurb: '5 min' },
  rapid: { key: 'rapid', name: 'Rapid', base: 10 * 60, inc: 0, blurb: '10 min' },
  classic: { key: 'classic', name: 'Classical', base: 30 * 60, inc: 0, blurb: '30 min' },
}

export function formatClock(ms) {
  if (ms < 0) ms = 0
  const total = Math.ceil(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  if (m >= 1) return `${m}:${String(s).padStart(2, '0')}`
  // under a minute: show tenths for urgency
  const tenths = Math.floor((ms % 1000) / 100)
  return `${s}.${tenths}`
}

// How long the analyst thinks when classifying a move live, per time control.
// (Fast games -> shallower live analysis so the UI keeps up; full depth in review.)
export const LIVE_ANALYSIS_MS = { blitz: 250, rapid: 400, classic: 600 }
