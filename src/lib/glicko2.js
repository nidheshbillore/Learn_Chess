// Glicko-2 rating system — the modern standard used by Lichess and others.
// A player is { rating, rd, vol }. New players start at 1500 / 350 / 0.06.
// Ratings on this scale are directly comparable to Lichess/FIDE-ish numbers.

const SCALE = 173.7178
const TAU = 0.5 // system constant: smaller = ratings change more slowly

export const DEFAULT_RATING = { rating: 1500, rd: 350, vol: 0.06 }

const g = (phi) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI))
const E = (mu, muJ, phiJ) => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)))

// Update `player` after a single game vs `opponent` with score s (1/0.5/0).
export function updateRating(player, opponent, s) {
  const mu = (player.rating - 1500) / SCALE
  const phi = player.rd / SCALE
  const sigma = player.vol

  const muJ = (opponent.rating - 1500) / SCALE
  const phiJ = opponent.rd / SCALE

  const gJ = g(phiJ)
  const e = E(mu, muJ, phiJ)
  const v = 1 / (gJ * gJ * e * (1 - e))
  const delta = v * gJ * (s - e)

  // Iterate to find new volatility (Illinois algorithm).
  const a = Math.log(sigma * sigma)
  const f = (x) => {
    const ex = Math.exp(x)
    const num = ex * (delta * delta - phi * phi - v - ex)
    const den = 2 * Math.pow(phi * phi + v + ex, 2)
    return num / den - (x - a) / (TAU * TAU)
  }

  let A = a
  let B
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v)
  } else {
    let k = 1
    while (f(a - k * TAU) < 0) k++
    B = a - k * TAU
  }
  let fA = f(A)
  let fB = f(B)
  let iter = 0
  while (Math.abs(B - A) > 1e-6 && iter++ < 100) {
    const C = A + ((A - B) * fA) / (fB - fA)
    const fC = f(C)
    if (fC * fB <= 0) {
      A = B
      fA = fB
    } else {
      fA = fA / 2
    }
    B = C
    fB = fC
  }
  const newVol = Math.exp(A / 2)

  const phiStar = Math.sqrt(phi * phi + newVol * newVol)
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v)
  const newMu = mu + newPhi * newPhi * gJ * (s - e)

  return {
    rating: Math.round(newMu * SCALE + 1500),
    rd: Math.max(30, Math.round(newPhi * SCALE)),
    vol: Math.round(newVol * 1e6) / 1e6,
  }
}

// Expected score (win probability) of player vs opponent — for previews.
export function expectedScore(player, opponent) {
  const mu = (player.rating - 1500) / SCALE
  const muJ = (opponent.rating - 1500) / SCALE
  const phiJ = opponent.rd / SCALE
  return E(mu, muJ, phiJ)
}
