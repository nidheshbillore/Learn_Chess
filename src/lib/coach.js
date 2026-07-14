// Turns raw engine output into human-readable coaching: SAN move names,
// candidate-move lists, and a plain-English explanation of a move's impact.
import { Chess } from 'chess.js'
import { winPct, LABELS } from './classify.js'

function hexToRgba(hex, a) {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

// Board decoration for a graded move: an arrow for the move you played, colored
// by its grade, plus tinted from/to squares. (No alternative-move suggestion.)
// Returns { arrows: [[from,to,color]], styles: {square: cssObject} }.
export function moveDecorations(move) {
  if (!move || !move.uci) return { arrows: [], styles: {} }
  const from = move.uci.slice(0, 2)
  const to = move.uci.slice(2, 4)
  const meta = LABELS[move.label] || { color: '#888', kind: 'good' }
  return {
    arrows: [[from, to, meta.color]],
    styles: {
      [from]: { background: hexToRgba(meta.color, 0.3) },
      [to]: { background: hexToRgba(meta.color, 0.45) },
    },
  }
}

// Convert a single UCI move to SAN in the context of `fen`.
export function uciToSan(fen, uci) {
  if (!uci) return null
  try {
    const c = new Chess(fen)
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' })
    return m ? m.san : null
  } catch {
    return null
  }
}

// Details about a move played in `fen`: san, whether it captures / checks, and
// the captured piece type.
export function moveInfo(fen, uci) {
  if (!uci) return null
  try {
    const c = new Chess(fen)
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' })
    if (!m) return null
    return {
      san: m.san,
      isCapture: m.flags.includes('c') || m.flags.includes('e'),
      captured: m.captured || null,
      isCheck: m.san.includes('+') || m.san.includes('#'),
    }
  } catch {
    return null
  }
}

// Convert a PV (array of UCI moves) into a short SAN line.
export function pvToSan(fen, pv, maxPlies = 6) {
  const out = []
  try {
    const c = new Chess(fen)
    for (const u of (pv || []).slice(0, maxPlies)) {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' })
      if (!m) break
      out.push(m.san)
    }
  } catch {}
  return out
}

const PIECE_NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

// Format an eval (centipawns, from the moving player's perspective) for display.
export function fmtEvalUser(cp) {
  if (cp == null) return '—'
  if (Math.abs(cp) >= 100000 - 1000) {
    const n = Math.abs(100000 - Math.abs(cp))
    return (cp > 0 ? '#' : '-#') + n
  }
  const v = cp / 100
  return (v > 0 ? '+' : '') + v.toFixed(1)
}

// Compose feedback on the move you played, as an array of short sentences.
// This describes the move's quality and its consequences — it does NOT suggest
// alternative moves.
//   data: {
//     label, winBefore, winAfter,
//     oppReply: {san, isCapture, captured, isCheck} | null,
//     evalAfter (mover perspective cp)
//   }
export function buildExplanation(d) {
  const out = []
  const wB = Math.round(d.winBefore)
  const wA = Math.round(d.winAfter)
  const drop = wB - wA

  if (d.label === 'book') {
    out.push('Known opening theory — a solid, well-established move.')
    return out
  }
  if (d.label === 'best') {
    out.push(`Best move. You keep your win chances around ${wA}%.`)
    return out
  }
  if (d.label === 'great' || d.label === 'good') {
    out.push(`Solid move — win chances ${wB}% → ${wA}%.`)
    return out
  }

  // Error-level moves (inaccuracy / mistake / miss / blunder).
  const sev =
    d.label === 'blunder' ? 'a serious error' : d.label === 'mistake' ? 'a mistake' : d.label === 'miss' ? 'a missed chance' : 'slightly inaccurate'
  out.push(`This is ${sev}: your win chances fell from ${wB}% to ${wA}% (−${drop}).`)

  // What the move now allows for the opponent (a consequence of your move).
  if (d.oppReply) {
    if (d.oppReply.isCapture && d.oppReply.captured) {
      out.push(`It lets the bot play ${d.oppReply.san}, winning your ${PIECE_NAME[d.oppReply.captured] || 'material'}.`)
    } else if (d.oppReply.isCheck) {
      out.push(`The bot can now hit you with ${d.oppReply.san}.`)
    } else if (drop >= 15) {
      out.push(`The bot's strongest reply is ${d.oppReply.san}.`)
    }
  }
  return out
}

export { winPct }
