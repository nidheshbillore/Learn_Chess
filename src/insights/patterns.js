// Aggregates stored games into "how you play / how you think" insights.
import { detectOpening } from '../lib/openings.js'

const ERROR_LABELS = ['inaccuracy', 'mistake', 'miss', 'blunder']

// Count pieces (excluding kings) from a FEN to estimate game phase.
function piecesFromFen(fen) {
  const board = fen.split(' ')[0]
  let n = 0
  for (const ch of board) if (/[pnbrqPNBRQ]/.test(ch)) n++
  return n
}

function phaseOf(move) {
  if (move.ply <= 16) return 'opening'
  const pieces = move.fenBefore ? piecesFromFen(move.fenBefore) : 32
  if (pieces <= 12) return 'endgame'
  return 'middlegame'
}

const empty = () => ({ blunder: 0, mistake: 0, inaccuracy: 0, miss: 0, total: 0 })

export function computeInsights(games) {
  const out = {
    games: games.length,
    wins: 0,
    draws: 0,
    losses: 0,
    accuracyAll: [],
    accuracyTrend: [], // {date, accuracy}
    errors: empty(),
    userMoves: 0,
    byPhase: { opening: empty(), middlegame: empty(), endgame: empty() },
    byColor: {
      white: { games: 0, wins: 0, accSum: 0 },
      black: { games: 0, wins: 0, accSum: 0 },
    },
    timeTrouble: { ttMoves: 0, ttErrors: 0, normalMoves: 0, normalErrors: 0 },
    speed: { fastMoves: 0, fastErrors: 0, slowMoves: 0, slowErrors: 0 },
    openings: {}, // name -> {games, wins, accSum}
  }

  for (const g of games) {
    // result from user's perspective
    const userWon =
      (g.userColor === 'white' && g.result === '1-0') ||
      (g.userColor === 'black' && g.result === '0-1')
    const draw = g.result === '1/2-1/2'
    if (draw) out.draws++
    else if (userWon) out.wins++
    else out.losses++

    out.accuracyAll.push(g.accuracy ?? 0)
    out.accuracyTrend.push({ date: g.date, accuracy: g.accuracy ?? 0 })

    const colorBucket = out.byColor[g.userColor]
    colorBucket.games++
    if (userWon) colorBucket.wins++
    colorBucket.accSum += g.accuracy ?? 0

    const opName = g.opening || detectOpening(g.sanMoves || [])?.name || 'Irregular'
    const ob = (out.openings[opName] ||= { games: 0, wins: 0, accSum: 0 })
    ob.games++
    if (userWon) ob.wins++
    ob.accSum += g.accuracy ?? 0

    const userMoves = (g.moves || []).filter((m) => m.side === g.userColor)
    for (const m of userMoves) {
      out.userMoves++
      out.errors.total++
      const isError = ERROR_LABELS.includes(m.label)
      if (isError) out.errors[m.label]++

      const phase = phaseOf(m)
      out.byPhase[phase].total++
      if (isError && m.label !== 'inaccuracy') {
        // count meaningful errors per phase (mistake/miss/blunder)
      }
      if (ERROR_LABELS.includes(m.label)) out.byPhase[phase][m.label]++

      // time trouble: under 30s on the clock
      if (m.timeLeftMs != null && m.timeLeftMs < 30000) {
        out.timeTrouble.ttMoves++
        if (isError) out.timeTrouble.ttErrors++
      } else if (m.timeLeftMs != null) {
        out.timeTrouble.normalMoves++
        if (isError) out.timeTrouble.normalErrors++
      }

      // speed: moves played in under 3s flagged as "fast"
      if (m.moveTimeMs != null) {
        if (m.moveTimeMs < 3000) {
          out.speed.fastMoves++
          if (isError) out.speed.fastErrors++
        } else {
          out.speed.slowMoves++
          if (isError) out.speed.slowErrors++
        }
      }
    }
  }

  return out
}

// Turn the raw aggregate into ranked, human-readable insight strings.
export function deriveNarratives(s) {
  const out = []
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0)
  const per = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0) // per move %

  if (s.userMoves === 0) return ['Play a few games and your patterns will appear here.']

  // Most damaging error type
  const errs = [
    ['blunders', s.errors.blunder],
    ['mistakes', s.errors.mistake],
    ['missed wins', s.errors.miss],
    ['inaccuracies', s.errors.inaccuracy],
  ].sort((a, b) => b[1] - a[1])
  out.push(
    `Your most common error type is **${errs[0][0]}** (${errs[0][1]} total, ${per(
      errs[0][1],
      s.userMoves
    )}% of your moves).`
  )

  // Worst phase by blunder+mistake rate
  const phaseRate = (p) =>
    per((s.byPhase[p].blunder || 0) + (s.byPhase[p].mistake || 0) + (s.byPhase[p].miss || 0), s.byPhase[p].total)
  const phases = ['opening', 'middlegame', 'endgame']
    .map((p) => [p, phaseRate(p), s.byPhase[p].total])
    .filter((x) => x[2] >= 3)
    .sort((a, b) => b[1] - a[1])
  if (phases.length) {
    out.push(`You go wrong most often in the **${phases[0][0]}** (${phases[0][1]}% serious-error rate there).`)
  }

  // Time trouble
  const tt = s.timeTrouble
  if (tt.ttMoves >= 5) {
    const ttRate = per(tt.ttErrors, tt.ttMoves)
    const normRate = per(tt.normalErrors, tt.normalMoves)
    if (ttRate > normRate * 1.3) {
      out.push(
        `Time pressure hurts you: ${ttRate}% error rate under 30s on the clock vs ${normRate}% otherwise. Manage your clock earlier.`
      )
    }
  }

  // Speed / impulsiveness
  const sp = s.speed
  if (sp.fastMoves >= 8) {
    const fastRate = per(sp.fastErrors, sp.fastMoves)
    const slowRate = per(sp.slowErrors, sp.slowMoves)
    if (fastRate > slowRate * 1.3) {
      out.push(
        `You blunder more when you move fast (${fastRate}% errors on <3s moves vs ${slowRate}% on longer thinks). A quick blunder-check before moving would help.`
      )
    }
  }

  // Color
  const w = s.byColor.white
  const b = s.byColor.black
  if (w.games >= 3 && b.games >= 3) {
    const ww = pct(w.wins, w.games)
    const bw = pct(b.wins, b.games)
    if (Math.abs(ww - bw) >= 15) {
      const strong = ww > bw ? 'White' : 'Black'
      out.push(`You're noticeably stronger with **${strong}** (${ww}% wins as White vs ${bw}% as Black).`)
    }
  }

  // Best / worst opening (min 3 games)
  const ops = Object.entries(s.openings)
    .filter(([, o]) => o.games >= 3)
    .map(([name, o]) => ({ name, games: o.games, win: pct(o.wins, o.games), acc: o.accSum / o.games }))
  if (ops.length) {
    const best = [...ops].sort((a, b) => b.win - a.win)[0]
    const worst = [...ops].sort((a, b) => a.win - b.win)[0]
    out.push(`Best results in the **${best.name}** (${best.win}% over ${best.games} games).`)
    if (worst.name !== best.name)
      out.push(`Struggle most in the **${worst.name}** (${worst.win}% over ${worst.games} games).`)
  }

  return out
}
