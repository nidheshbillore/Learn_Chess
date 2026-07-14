// Compact opening book for naming games and flagging "book" moves.
// Sequences are SAN, space-separated. We match the longest prefix.
// Not exhaustive — covers the most common lines a club player meets.
const OPENINGS = [
  ['Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'],
  ['Italian Game', 'e4 e5 Nf3 Nc6 Bc4'],
  ['Italian, Giuoco Piano', 'e4 e5 Nf3 Nc6 Bc4 Bc5'],
  ['Two Knights Defense', 'e4 e5 Nf3 Nc6 Bc4 Nf6'],
  ['Scotch Game', 'e4 e5 Nf3 Nc6 d4'],
  ['Petrov Defense', 'e4 e5 Nf3 Nf6'],
  ['Philidor Defense', 'e4 e5 Nf3 d6'],
  ['Vienna Game', 'e4 e5 Nc3'],
  ['King’s Gambit', 'e4 e5 f4'],
  ['Sicilian Defense', 'e4 c5'],
  ['Sicilian, Najdorf', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'],
  ['Sicilian, Dragon', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6'],
  ['Sicilian, Sveshnikov', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5'],
  ['Sicilian, Alapin', 'e4 c5 c3'],
  ['French Defense', 'e4 e6'],
  ['French, Advance', 'e4 e6 d4 d5 e5'],
  ['French, Winawer', 'e4 e6 d4 d5 Nc3 Bb4'],
  ['Caro-Kann Defense', 'e4 c6'],
  ['Caro-Kann, Advance', 'e4 c6 d4 d5 e5'],
  ['Scandinavian Defense', 'e4 d5'],
  ['Pirc Defense', 'e4 d6 d4 Nf6 Nc3 g6'],
  ['Modern Defense', 'e4 g6'],
  ['Alekhine Defense', 'e4 Nf6'],
  ['Queen’s Gambit', 'd4 d5 c4'],
  ['Queen’s Gambit Declined', 'd4 d5 c4 e6'],
  ['Queen’s Gambit Accepted', 'd4 d5 c4 dxc4'],
  ['Slav Defense', 'd4 d5 c4 c6'],
  ['London System', 'd4 d5 Bf4'],
  ['London System', 'd4 Nf6 Bf4'],
  ['Nimzo-Indian Defense', 'd4 Nf6 c4 e6 Nc3 Bb4'],
  ['Queen’s Indian Defense', 'd4 Nf6 c4 e6 Nf3 b6'],
  ['King’s Indian Defense', 'd4 Nf6 c4 g6 Nc3 Bg7'],
  ['Grünfeld Defense', 'd4 Nf6 c4 g6 Nc3 d5'],
  ['Catalan Opening', 'd4 Nf6 c4 e6 g3'],
  ['Benoni Defense', 'd4 Nf6 c4 c5'],
  ['Dutch Defense', 'd4 f5'],
  ['English Opening', 'c4'],
  ['Réti Opening', 'Nf3 d5 c4'],
  ['King’s Indian Attack', 'Nf3 d5 g3'],
  ['Bird’s Opening', 'f4'],
]

// Pre-split for matching.
const TABLE = OPENINGS.map(([name, line]) => ({ name, moves: line.split(' ') }))

// Given the SAN moves played so far, return { name, plies } of the longest
// matching opening prefix, or null.
export function detectOpening(sanMoves) {
  let best = null
  for (const op of TABLE) {
    const len = Math.min(op.moves.length, sanMoves.length)
    let match = len > 0
    for (let i = 0; i < len; i++) {
      if (op.moves[i] !== sanMoves[i]) {
        match = false
        break
      }
    }
    if (match && (!best || len > best.plies)) best = { name: op.name, plies: len }
  }
  return best
}

// Is the move at index `ply` (0-based) still within known theory?
export function isBookMove(sanMoves, ply) {
  const op = detectOpening(sanMoves.slice(0, ply + 1))
  return !!op && op.plies >= ply + 1
}
