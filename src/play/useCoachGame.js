// "Play with Coach" — a coached game with a per-move clock (not a total clock).
//  - The coach narrates EVERY move (yours and its own).
//  - The per-move budget resets each of your turns; running out cuts it 10%.
//  - A score blends move accuracy with how fast you moved (timeouts penalised).
//  - One-move rewind lets you retake your last move.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { getEngines } from '../engine/engineManager.js'
import { classifyMove, scoreToCp, winPct, moveAccuracy } from '../lib/classify.js'
import { uciToSan, moveInfo, buildExplanation } from '../lib/coach.js'
import { sounds } from '../lib/audio.js'
import { speak } from '../lib/speech.js'

const uciOf = (m) => m.from + m.to + (m.promotion || '')
const ANALYSIS_MS = 500
const MIN_BUDGET_MS = 5000
const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export function useCoachGame() {
  const [status, setStatus] = useState('config') // config | playing | over
  const [fen, setFen] = useState(new Chess().fen())
  const [userColor, setUserColor] = useState('white')
  const [perMoveSec, setPerMoveSec] = useState(60)
  const [moves, setMoves] = useState([])
  const [msLeft, setMsLeft] = useState(60000)
  const [budgetMs, setBudgetMs] = useState(60000)
  const [activeIsUser, setActiveIsUser] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [coach, setCoach] = useState({ message: '', tone: 'neutral' })
  const [score, setScore] = useState(0)
  const [breakdown, setBreakdown] = useState([])
  const [timeouts, setTimeouts] = useState(0)
  const [lastMove, setLastMove] = useState(null)
  const [engineReady, setEngineReady] = useState(false)
  const [summary, setSummary] = useState(null)

  const game = useRef(new Chess())
  const enginesRef = useRef(null)
  const turnRef = useRef(null) // 'user' | 'coach' | null
  const userCharRef = useRef('w')
  const baseBudgetRef = useRef(60000)
  const budgetRef = useRef(60000)
  const msLeftRef = useRef(60000)
  const moveStart = useRef(0)
  const timedOutRef = useRef(false)
  const finishedRef = useRef(false)
  const clockTimer = useRef(null)
  const scoreRef = useRef(0)
  const pending = useRef([])

  useEffect(() => {
    getEngines().then((e) => {
      enginesRef.current = e
      setEngineReady(true)
    })
    return () => stopClock()
  }, [])

  const stopClock = () => {
    if (clockTimer.current) {
      clearInterval(clockTimer.current)
      clockTimer.current = null
    }
  }

  // Show a coach line AND speak it. Returns a promise that resolves once the
  // line has been delivered, so callers can hold the next action until then.
  const say = (message, tone = 'neutral') => {
    setCoach({ message, tone })
    return speak(message)
  }

  async function analyze(fenStr) {
    const { analyst } = enginesRef.current
    const r = await analyst.go({ fen: fenStr, movetime: ANALYSIS_MS })
    return { cp: scoreToCp(r), bestMove: r.bestMove }
  }

  const flash = (mv) => setLastMove({ from: mv.from, to: mv.to })

  // ---- per-move clock for the user's turn ----
  function startUserClock() {
    stopClock()
    timedOutRef.current = false
    msLeftRef.current = budgetRef.current
    setMsLeft(msLeftRef.current)
    setBudgetMs(budgetRef.current)
    turnRef.current = 'user'
    setActiveIsUser(true)
    moveStart.current = performance.now()
    let last = performance.now()
    clockTimer.current = setInterval(() => {
      const now = performance.now()
      msLeftRef.current -= now - last
      last = now
      if (msLeftRef.current <= 0 && !timedOutRef.current) {
        msLeftRef.current = 0
        timedOutRef.current = true
        budgetRef.current = Math.max(MIN_BUDGET_MS, Math.round(budgetRef.current * 0.9))
        setBudgetMs(budgetRef.current)
        setTimeouts((t) => t + 1)
        sounds.err()
        say(
          `⏰ Out of time! Your per-move budget drops 10% to ${Math.round(budgetRef.current / 1000)}s from now on. Make your move when you're ready.`,
          'error'
        )
      }
      setMsLeft(Math.max(0, msLeftRef.current))
    }, 100)
  }

  function pushMove(rec) {
    setMoves((m) => [...m, rec])
  }
  function patchMove(ply, patch) {
    setMoves((m) => m.map((x) => (x.ply === ply ? { ...x, ...patch } : x)))
  }

  const botColor = () => (userCharRef.current === 'w' ? 'black' : 'white')

  // ---- the user plays a move ----
  const onDrop = useCallback((from, to) => {
    if (status !== 'playing' || turnRef.current !== 'user') return false
    let mv
    try {
      mv = game.current.move({ from, to, promotion: 'q' })
    } catch {
      mv = null
    }
    if (!mv) return false
    stopClock()
    const elapsed = performance.now() - moveStart.current
    const timedOut = timedOutRef.current
    const usedBudget = budgetRef.current
    const fenBefore = game.current.history({ verbose: true }).slice(-1)[0].before
    const fenAfter = game.current.fen()
    const ply = game.current.history().length
    turnRef.current = null
    setActiveIsUser(false)
    pushMove({ ply, side: userColor, san: mv.san, uci: uciOf(mv), fenBefore, fenAfter, timeMs: Math.round(elapsed), timedOut, label: null })
    setFen(fenAfter)
    flash(mv)
    sounds.forMove(mv)
    runAfterUserMove({ ply, san: mv.san, fenBefore, fenAfter, uci: uciOf(mv), elapsed, timedOut, budget: usedBudget })
    return true
  }, [status, userColor])

  // Comment on YOUR move first, let it land, then the coach replies & narrates.
  async function runAfterUserMove(args) {
    // scoreAndCoachUserMove resolves only AFTER the spoken/written explanation
    // of your move has finished — so the coach never moves mid-explanation.
    await scoreAndCoachUserMove(args)
    if (checkOver() || finishedRef.current) return
    await new Promise((r) => setTimeout(r, 350)) // a short breath
    if (finishedRef.current) return
    await botMove()
  }

  function scoreAndCoachUserMove({ ply, san, fenBefore, fenAfter, uci, elapsed, timedOut, budget }) {
    const p = (async () => {
      const before = await analyze(fenBefore)
      const afterRaw = await analyze(fenAfter)
      const moverAfterCp = -afterRaw.cp
      const res = classifyMove({ best: { cp: before.cp, move: before.bestMove }, after: { cp: moverAfterCp }, played: uci, isBook: false })
      const winBefore = winPct(before.cp)
      const winAfter = winPct(moverAfterCp)
      const acc = res.accuracy ?? moveAccuracy(winBefore, winAfter)
      const oppReply = afterRaw.bestMove ? moveInfo(fenAfter, afterRaw.bestMove) : null
      const expl = buildExplanation({ label: res.label, winBefore, winAfter, oppReply, evalAfter: moverAfterCp })

      // ---- scoring: accuracy + speed, minus timeout penalty ----
      const within = !timedOut
      const speedRatio = within ? Math.max(0, 1 - elapsed / budget) : 0
      let pts = Math.round(acc) + Math.round(speedRatio * 30) - (within ? 0 : 25)
      pts = Math.max(-50, pts)
      scoreRef.current += pts
      setScore(scoreRef.current)
      patchMove(ply, { ...res, accuracy: acc, points: pts })
      setBreakdown((b) => [...b, { ply, san, label: res.label, accuracy: Math.round(acc), timeMs: Math.round(elapsed), timedOut, points: pts }])

      const head =
        res.label === 'best' || res.label === 'great'
          ? 'Excellent.'
          : res.label === 'good'
            ? 'Good move.'
            : res.label === 'inaccuracy'
              ? 'A little inaccurate.'
              : res.label === 'mistake'
                ? 'That’s a mistake.'
                : res.label === 'blunder'
                  ? 'Careful — that’s a blunder.'
                  : 'Okay.'
      const timeNote = timedOut ? ' You went over time, so that cost you.' : ''
      await say(`${head} ${expl.join(' ')}${timeNote} (${pts >= 0 ? '+' : ''}${pts} pts)`, res.kind === 'error' ? 'error' : 'success')
    })().catch(() => {})
    pending.current.push(p)
    return p
  }

  // ---- the coach replies ----
  async function botMove() {
    if (finishedRef.current) return
    const { opponent } = enginesRef.current
    setThinking(true)
    turnRef.current = 'coach'
    const r = await opponent.go({ fen: game.current.fen(), movetime: 700 })
    if (finishedRef.current || !r.bestMove) {
      setThinking(false)
      return
    }
    const fenBefore = game.current.fen()
    const mv = game.current.move({ from: r.bestMove.slice(0, 2), to: r.bestMove.slice(2, 4), promotion: r.bestMove[4] || 'q' })
    const ply = game.current.history().length
    pushMove({ ply, side: botColor(), san: mv.san, uci: uciOf(mv), fenBefore, fenAfter: game.current.fen(), label: null })
    setFen(game.current.fen())
    flash(mv)
    sounds.forMove(mv)
    setThinking(false)
    await narrateBotMove(mv, fenBefore, game.current.fen())
    if (checkOver()) return
    startUserClock()
  }

  async function narrateBotMove(mv, fenBefore, fenAfter) {
    const info = moveInfo(fenBefore, uciOf(mv))
    let s = `I'll play ${mv.san}`
    if (info?.isCapture && info.captured) s += `, taking your ${PIECE[info.captured] || 'piece'}`
    s += mv.san.includes('#') ? ' — checkmate!' : mv.san.includes('+') ? ' — check' : '.'
    try {
      const after = await analyze(fenAfter) // eval from your (the user's) perspective
      if (after.cp <= -150) s += ' I’m pressing for an advantage here — watch out.'
      else if (after.cp >= 150) s += ' You’re better in this position, though.'
      else s += ' The game stays balanced.'
    } catch {}
    say(s)
  }

  function checkOver() {
    if (!game.current.isGameOver()) return false
    stopClock()
    finishedRef.current = true
    turnRef.current = null
    setActiveIsUser(false)
    setStatus('over')
    sounds.gameEnd()
    let verdict
    if (game.current.isCheckmate()) {
      const loserIsUser = game.current.turn() === userCharRef.current
      verdict = loserIsUser ? 'Checkmate — I got you this time.' : 'Checkmate — you won! Beautifully done.'
    } else {
      verdict = 'It’s a draw.'
    }
    finishSummary(verdict)
    return true
  }

  async function finishSummary(verdict) {
    try {
      await Promise.all(pending.current)
    } catch {}
    setBreakdown((b) => {
      const userMoves = b.length
      const avgAcc = userMoves ? Math.round(b.reduce((a, m) => a + m.accuracy, 0) / userMoves) : 0
      const avgTime = userMoves ? Math.round(b.reduce((a, m) => a + m.timeMs, 0) / userMoves / 100) / 10 : 0
      setSummary({ total: scoreRef.current, userMoves, avgAcc, avgTime, timeouts: timeoutsRef.current })
      say(`${verdict} Final score ${scoreRef.current} over ${userMoves} moves — ${avgAcc}% average accuracy. ${avgAcc >= 80 ? 'Sharp play!' : 'Keep practising and watch the clock.'}`)
      return b
    })
  }
  // keep a ref of timeouts for the summary (state may lag in the updater)
  const timeoutsRef = useRef(0)
  useEffect(() => {
    timeoutsRef.current = timeouts
  }, [timeouts])

  // ---- one-move rewind: retake your last move ----
  const rewind = useCallback(() => {
    if (status !== 'playing' || turnRef.current !== 'user') return
    if (game.current.history().length === 0) return
    stopClock()
    const first = game.current.undo() // undo coach's reply (or your move if no reply)
    if (!first) return
    if (game.current.turn() !== userCharRef.current) game.current.undo() // also undo your move
    // sync state to the shortened history
    setMoves((ms) => ms.slice(0, game.current.history().length))
    setBreakdown((b) => {
      const nb = [...b]
      const removed = nb.pop()
      if (removed) {
        scoreRef.current -= removed.points
        setScore(scoreRef.current)
      }
      return nb
    })
    setFen(game.current.fen())
    setLastMove(null)
    say('Rewound to your last move. Try a different idea — take your time.')
    startUserClock()
  }, [status])

  const start = useCallback(async (sec, color) => {
    await getEngines()
    const { opponent } = enginesRef.current
    opponent.newGame()
    await opponent.setStrength({ skill: 8 }) // a moderate, instructive coach
    game.current = new Chess()
    userCharRef.current = color === 'white' ? 'w' : 'b'
    finishedRef.current = false
    baseBudgetRef.current = sec * 1000
    budgetRef.current = sec * 1000
    scoreRef.current = 0
    pending.current = []
    setUserColor(color)
    setPerMoveSec(sec)
    setScore(0)
    setBreakdown([])
    setTimeouts(0)
    setSummary(null)
    setMoves([])
    setLastMove(null)
    setBudgetMs(budgetRef.current)
    setMsLeft(budgetRef.current)
    setFen(game.current.fen())
    setStatus('playing')
    say(
      `Let's play! You have ${sec >= 60 ? sec / 60 + ' minute' + (sec === 60 ? '' : 's') : sec + ' seconds'} per move. I'll talk you through every move. Good luck — your turn.`
    )
    if (color === 'black') await botMove()
    else startUserClock()
  }, [])

  const endSession = useCallback(() => {
    if (status !== 'playing') return
    stopClock()
    finishedRef.current = true
    turnRef.current = null
    setActiveIsUser(false)
    setStatus('over')
    finishSummary('Session ended.')
  }, [status])

  const backToConfig = useCallback(() => {
    stopClock()
    setStatus('config')
    setSummary(null)
  }, [])

  return {
    status, fen, userColor, perMoveSec, moves, msLeft, budgetMs, activeIsUser, thinking,
    coach, score, breakdown, timeouts, lastMove, engineReady, summary,
    canRewind: status === 'playing' && activeIsUser && moves.length > 0,
    onDrop, start, rewind, endSession, backToConfig,
  }
}
