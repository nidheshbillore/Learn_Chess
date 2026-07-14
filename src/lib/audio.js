// Synthesized chess sound effects via the Web Audio API — no audio files needed.
import { settings } from './settings.js'

let ctx = null
function ac() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)()
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

// A short pitched blip with an exponential decay envelope.
function tone({ freq = 200, dur = 0.08, type = 'sine', gain = 0.18, slideTo = null }) {
  const c = ac()
  if (!c) return
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur)
  g.gain.setValueAtTime(gain, c.currentTime)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur)
  o.connect(g).connect(c.destination)
  o.start()
  o.stop(c.currentTime + dur)
}

// A filtered noise burst — the "click" of a piece landing.
function clack({ dur = 0.04, gain = 0.3, cutoff = 1400 }) {
  const c = ac()
  if (!c) return
  const n = Math.floor(c.sampleRate * dur)
  const buf = c.createBuffer(1, n, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2)
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = cutoff
  const g = c.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(c.destination)
  src.start()
}

const guard = (fn) => (...a) => {
  if (!settings.sfx) return
  try {
    fn(...a)
  } catch {}
}

export const sounds = {
  move: guard(() => {
    clack({ dur: 0.035, gain: 0.22, cutoff: 1100 })
    tone({ freq: 180, slideTo: 120, dur: 0.06, type: 'sine', gain: 0.1 })
  }),
  capture: guard(() => {
    clack({ dur: 0.06, gain: 0.38, cutoff: 2600 })
    tone({ freq: 150, slideTo: 80, dur: 0.07, type: 'triangle', gain: 0.1 })
  }),
  check: guard(() => {
    tone({ freq: 760, dur: 0.1, type: 'square', gain: 0.08 })
    setTimeout(() => tone({ freq: 1015, dur: 0.1, type: 'square', gain: 0.07 }), 95)
  }),
  castle: guard(() => {
    clack({ dur: 0.04, gain: 0.24, cutoff: 1100 })
    setTimeout(() => clack({ dur: 0.04, gain: 0.24, cutoff: 1100 }), 75)
  }),
  gameEnd: guard(() => {
    ;[523, 659, 784].forEach((f, i) => setTimeout(() => tone({ freq: f, dur: 0.2, type: 'sine', gain: 0.12 }), i * 130))
  }),
  ok: guard(() => tone({ freq: 880, dur: 0.07, type: 'sine', gain: 0.1 })),
  err: guard(() => tone({ freq: 150, dur: 0.12, type: 'square', gain: 0.09 })),

  // Pick the right sound for a chess.js move object.
  forMove(mv) {
    if (!mv) return
    const san = mv.san || ''
    const flags = mv.flags || ''
    if (san.includes('+')) sounds.check()
    else if (flags.includes('k') || flags.includes('q')) sounds.castle()
    else if (flags.includes('c') || flags.includes('e')) sounds.capture()
    else sounds.move()
  },
}

// Resume/unlock the audio context on a user gesture (browsers require this).
export function primeAudio() {
  ac()
}

// Browsers start the AudioContext "suspended" and may re-suspend it after the
// tab is hidden or idle. Resume it on EVERY gesture (cheap, idempotent) and when
// the tab regains focus, so sound never silently dies mid-session.
if (typeof window !== 'undefined') {
  const resume = () => {
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {})
    else if (!ctx) ac()
  }
  window.addEventListener('pointerdown', resume)
  window.addEventListener('keydown', resume)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resume()
  })
}
