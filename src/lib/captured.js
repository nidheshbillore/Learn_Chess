// Works out which pieces each side has lost from a FEN, plus material balance.
const START = { p: 8, n: 2, b: 2, r: 2, q: 1 }
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 }
const ORDER = ['q', 'r', 'b', 'n', 'p'] // display order, most valuable first

export function capturedFromFen(fen) {
  const board = fen.split(' ')[0]
  const have = { w: {}, b: {} }
  for (const ch of board) {
    if (/[pnbrq]/.test(ch)) have.b[ch] = (have.b[ch] || 0) + 1
    else if (/[PNBRQ]/.test(ch)) {
      const t = ch.toLowerCase()
      have.w[t] = (have.w[t] || 0) + 1
    }
  }
  const lostBy = (side) => {
    const list = []
    for (const t of ORDER) {
      const missing = (START[t] || 0) - (have[side][t] || 0)
      for (let i = 0; i < missing; i++) list.push(t)
    }
    return list
  }
  const whiteLost = lostBy('w') // white pieces captured by Black
  const blackLost = lostBy('b') // black pieces captured by White
  const score = (arr) => arr.reduce((a, t) => a + VALUE[t], 0)
  const advantage = score(blackLost) - score(whiteLost) // >0 = White ahead
  return { whiteLost, blackLost, advantage }
}

// Filled glyphs (uniform shapes); color is applied via CSS per side.
export const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' }
