// Coach voice via the browser's built-in SpeechSynthesis — no files, no network.
import { settings } from './settings.js'

let preferred = null

function pickVoice() {
  const synth = typeof window !== 'undefined' && window.speechSynthesis
  if (!synth) return
  const vs = synth.getVoices() || []
  preferred =
    vs.find((v) => /^en/i.test(v.lang) && /(natural|samantha|google|aria|jenny)/i.test(v.name)) ||
    vs.find((v) => /^en[-_]?(US|GB)/i.test(v.lang)) ||
    vs.find((v) => /^en/i.test(v.lang)) ||
    vs[0] ||
    null
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  pickVoice()
  window.speechSynthesis.onvoiceschanged = pickVoice
}

// Strip emoji / symbols / chess marks so the spoken text sounds natural.
function sanitize(t) {
  return (t || '')
    .replace(/✓/g, '')
    .replace(/→/g, ' to ')
    .replace(/[•·]/g, ' ')
    .replace(/…/g, '. ')
    .replace(/[\u{1F000}-\u{1FAFF}☀-➿←-⇿⬀-⯿♚♛♜♝♞♟]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Rough time to read text silently (when voice is off) so the on-screen line
// isn't cut off before it can be read.
export function readEstimateMs(text) {
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length
  return Math.min(4500, Math.max(900, words * 230))
}

// Chrome pauses its speech engine after ~15s of speaking and gets stuck. This
// keep-alive nudges it with resume() while anything is being spoken.
let keepAlive = null
function startKeepAlive() {
  if (keepAlive || typeof window === 'undefined') return
  keepAlive = setInterval(() => {
    const s = window.speechSynthesis
    if (!s || !s.speaking) {
      clearInterval(keepAlive)
      keepAlive = null
      return
    }
    try {
      s.resume()
    } catch {}
  }, 8000)
}

// Split text into short sentence-sized chunks so no single utterance is long
// enough to trip the 15-second cutoff.
function chunkText(text) {
  const parts = text.match(/[^.!?]+[.!?]*/g) || [text]
  const out = []
  let cur = ''
  for (const p of parts) {
    if ((cur + p).length > 160 && cur) {
      out.push(cur.trim())
      cur = p
    } else {
      cur += p
    }
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

// Speak `text`. Returns a Promise that resolves when speaking finishes — or,
// if voice is off/unsupported, after an estimated reading time — so callers can
// hold off on the next action until the line has been delivered.
export function speak(text) {
  const clean = sanitize(text)
  const synth = typeof window !== 'undefined' && window.speechSynthesis
  return new Promise((resolve) => {
    if (!synth || !settings.voice || !clean) {
      setTimeout(resolve, clean ? readEstimateMs(clean) : 0)
      return
    }
    try {
      synth.cancel() // interrupt any prior line (also clears a stuck queue)
    } catch {}
    const chunks = chunkText(clean)
    let i = 0
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(safety)
      resolve()
    }
    const speakNext = () => {
      if (done) return
      if (i >= chunks.length) return finish()
      const u = new SpeechSynthesisUtterance(chunks[i++])
      if (preferred) u.voice = preferred
      u.rate = 1.02
      u.pitch = 1.0
      u.onend = speakNext
      u.onerror = speakNext // skip a failed chunk, keep going
      try {
        synth.speak(u)
      } catch {
        speakNext()
      }
    }
    // safety net in case events never fire (browser stuck)
    const safety = setTimeout(finish, readEstimateMs(clean) + 12000)
    startKeepAlive()
    speakNext()
  })
}

export function cancelSpeech() {
  if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel()
}

export function speechSupported() {
  return typeof window !== 'undefined' && !!window.speechSynthesis
}
