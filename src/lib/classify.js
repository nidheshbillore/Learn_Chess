// Move quality classification using a win-probability model (Lichess-style).
//
// Evaluations are centipawns *from the perspective of the side that just moved*.
//   evalBest  = best eval available before the move (engine's top choice)
//   evalAfter = eval of the position the player actually reached
// The drop in win% between these two is what defines blunder / mistake / etc.

// Convert centipawns (side-to-move perspective) to a win probability in [0,100].
export function winPct(cp) {
  if (cp == null) return 50
  const c = Math.max(-1500, Math.min(1500, cp))
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1)
}

// Mate scores get folded into a very large centipawn-equivalent.
export function scoreToCp({ scoreCp, mate }) {
  if (mate != null) return mate > 0 ? 100000 - mate : -100000 - mate
  return scoreCp ?? 0
}

// Per-move accuracy 0-100 (Lichess curve) from win% before/after (same side).
export function moveAccuracy(winBefore, winAfter) {
  const drop = Math.max(0, winBefore - winAfter)
  const acc = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669
  return Math.max(0, Math.min(100, acc))
}

export const LABELS = {
  best: { name: 'Best', plural: 'Best', kind: 'good', color: '#3aab5c' },
  great: { name: 'Great', plural: 'Great', kind: 'good', color: '#3aab5c' },
  good: { name: 'Good', plural: 'Good', kind: 'good', color: '#7fa650' },
  book: { name: 'Book', plural: 'Book', kind: 'good', color: '#a88865' },
  inaccuracy: { name: 'Inaccuracy', plural: 'Inaccuracies', kind: 'error', color: '#f0c000' },
  mistake: { name: 'Mistake', plural: 'Mistakes', kind: 'error', color: '#e8902a' },
  miss: { name: 'Miss', plural: 'Misses', kind: 'error', color: '#e87a3a' },
  blunder: { name: 'Blunder', plural: 'Blunders', kind: 'error', color: '#d63d3d' },
}

// Classify a single move.
//   best:   engine eval/move BEFORE the move  { cp, move }   (mover perspective)
//   after:  eval AFTER the move, ALREADY in mover perspective { cp }
//   played: the played move in uci (e.g. 'e2e4')
//   isBook: true if still in known opening theory
export function classifyMove({ best, after, played, isBook }) {
  if (isBook) return makeResult('book', best, after, played)

  const winBefore = winPct(best.cp)
  const winAfter = winPct(after.cp)
  const drop = winBefore - winAfter // positive = got worse

  let label
  if (played && best.move && played === best.move) label = 'best'
  else if (drop < 2) label = 'great'
  else if (drop < 5) label = 'good'
  else if (drop < 10) label = 'inaccuracy'
  else if (drop < 20) label = 'mistake'
  else label = 'blunder'

  // "Miss": the player had a winning/clearly-better chance and let it slip.
  // We surface it for error-level drops where the best move was decisively good.
  const wasWinningChance = best.cp >= 250 || best.cp >= 100000 - 50 // big edge or forced mate
  const nowGone = after.cp < 100
  if ((label === 'mistake' || label === 'blunder' || label === 'inaccuracy') && wasWinningChance && nowGone) {
    label = 'miss'
  }

  return makeResult(label, best, after, played, drop)
}

function makeResult(label, best, after, played, drop = 0) {
  return {
    label,
    ...LABELS[label],
    cpLoss: Math.round((winPct(best.cp) - winPct(after.cp)) * 1) || 0,
    accuracy: moveAccuracy(winPct(best.cp), winPct(after.cp)),
    bestMove: best.move,
    playedMove: played,
    evalBefore: best.cp,
    evalAfter: after.cp,
    winDrop: Math.round(drop),
  }
}

// Average accuracy across a list of classified moves (one side).
export function gameAccuracy(moves) {
  if (!moves.length) return 100
  const sum = moves.reduce((a, m) => a + (m.accuracy ?? 100), 0)
  return Math.round((sum / moves.length) * 10) / 10
}
