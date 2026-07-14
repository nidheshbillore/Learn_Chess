// The core game loop: rules (chess.js), clocks, the opponent engine, and
// live move classification all coordinated here.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { getEngines } from '../engine/engineManager.js'
import { classifyMove, scoreToCp, gameAccuracy, winPct } from '../lib/classify.js'
import { uciToSan, moveInfo, buildExplanation } from '../lib/coach.js'
import { isBookMove, detectOpening } from '../lib/openings.js'
import { TIME_CONTROLS, LIVE_ANALYSIS_MS } from '../lib/timeControls.js'
import { botEloFor, engineStrengthFor, botRatingObject, difficultyLabel } from '../lib/adaptive.js'
import { updateRating } from '../lib/glicko2.js'
import { saveProfile, saveGame } from '../storage/db.js'
import { sounds } from '../lib/audio.js'

const uciOf = (m) => m.from + m.to + (m.promotion || '')
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export function usePlay({ profile, onProfileChange, onGameSaved }) {
  const [status, setStatus] = useState('config') // config | playing | finished
  const [fen, setFen] = useState(new Chess().fen())
  const [userColor, setUserColor] = useState('white')
  const [timeControl, setTimeControl] = useState('rapid')
  const [clocks, setClocks] = useState({ white: 0, black: 0 })
  const [activeColor, setActiveColor] = useState(null)
  const [moves, setMoves] = useState([])
  const [evalWhite, setEvalWhite] = useState(0)
  const [thinking, setThinking] = useState(false)
  const [botElo, setBotElo] = useState(1500)
  const [result, setResult] = useState(null) // {result, termination, accuracy, ratingBefore, ratingAfter}
  const [engineReady, setEngineReady] = useState(false)
  const [lastBadge, setLastBadge] = useState(null)
  // History browsing while the game continues in the background.
  const [followLive, setFollowLive] = useState(true)
  const [viewPly, setViewPly] = useState(0)
  // Transient last-move highlight (cleared after 2s).
  const [lastMove, setLastMove] = useState(null)

  const flashTimer = useRef(null)
  const game = useRef(new Chess())
  const enginesRef = useRef(null)
  const clockRef = useRef({ white: 0, black: 0 })
  const activeRef = useRef(null)
  const tickRef = useRef(null)
  const moveStart = useRef(0)
  const pending = useRef([])
  const botBusy = useRef(false)
  const finishedRef = useRef(false)
  const cfgRef = useRef({ userColor: 'white', timeControl: 'rapid', botElo: 1500 })

  // Warm up engines on mount.
  useEffect(() => {
    let alive = true
    getEngines().then((e) => {
      if (!alive) return
      enginesRef.current = e
      setEngineReady(true)
    })
    return () => {
      alive = false
      stopTick()
    }
  }, [])

  const stopTick = () => {
    if (tickRef.current) {
      clearInterval(tickRef.current)
      tickRef.current = null
    }
  }

  // Highlight the squares of the move just played, then fade after 2s.
  const flashMove = (uci) => {
    setLastMove({ from: uci.slice(0, 2), to: uci.slice(2, 4) })
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setLastMove(null), 2000)
  }

  const startTick = useCallback(() => {
    stopTick()
    let last = performance.now()
    tickRef.current = setInterval(() => {
      const now = performance.now()
      const dt = now - last
      last = now
      const color = activeRef.current
      if (!color) return
      clockRef.current[color] -= dt
      if (clockRef.current[color] <= 0) {
        clockRef.current[color] = 0
        setClocks({ ...clockRef.current })
        endGame('timeout', color === 'white' ? '0-1' : '1-0')
        return
      }
      setClocks({ ...clockRef.current })
    }, 100)
  }, [])

  // Run a fixed-time analysis; returns eval from side-to-move perspective,
  // plus the engine's candidate lines (for coaching/alternatives).
  async function analyze(fenStr, ms) {
    const { analyst } = enginesRef.current
    const r = await analyst.go({ fen: fenStr, movetime: ms })
    return { cp: scoreToCp(r), bestMove: r.bestMove, pv: r.pv, lines: r.lines }
  }

  const sideToMoveIsWhite = (fenStr) => fenStr.split(' ')[1] === 'w'

  function pushMove(record) {
    setMoves((prev) => [...prev, record])
  }
  function patchMove(ply, patch) {
    setMoves((prev) => prev.map((m) => (m.ply === ply ? { ...m, ...patch } : m)))
  }

  // Classify a user move in the background, build coaching, update record + eval.
  function classifyUserMove({ ply, fenBefore, fenAfter, uci, sanMoves }) {
    const ms = LIVE_ANALYSIS_MS[cfgRef.current.timeControl]
    const p = (async () => {
      const before = await analyze(fenBefore, ms) // mover perspective + candidate lines
      const afterRaw = await analyze(fenAfter, ms) // opponent perspective (+ their best reply)
      const moverAfterCp = -afterRaw.cp
      const isBook = isBookMove(sanMoves, ply - 1)
      const res = classifyMove({
        best: { cp: before.cp, move: before.bestMove },
        after: { cp: moverAfterCp },
        played: uci,
        isBook,
      })

      // ---- Feedback detail (about your move; no alternatives) ----
      const winBefore = winPct(before.cp)
      const winAfter = winPct(moverAfterCp)
      const playedSan = uciToSan(fenBefore, uci)
      const oppReply = afterRaw.bestMove ? moveInfo(fenAfter, afterRaw.bestMove) : null
      const explanation = buildExplanation({
        label: res.label,
        winBefore,
        winAfter,
        oppReply,
        evalAfter: moverAfterCp,
      })

      const coach = {
        ...res,
        winBefore: Math.round(winBefore),
        winAfter: Math.round(winAfter),
        playedSan,
        oppReplySan: oppReply?.san || null,
        explanation,
      }
      patchMove(ply, coach)
      setLastBadge({ ply, ...res })
      // eval bar in white perspective
      const whiteCp = sideToMoveIsWhite(fenAfter) ? afterRaw.cp : -afterRaw.cp
      setEvalWhite(whiteCp)
    })().catch(() => {})
    pending.current.push(p)
  }

  // Light eval after a bot move (for the eval bar + move list), no full classify.
  function evalAfterBot({ ply, fenAfter }) {
    const ms = LIVE_ANALYSIS_MS[cfgRef.current.timeControl]
    const p = (async () => {
      const after = await analyze(fenAfter, ms)
      const whiteCp = sideToMoveIsWhite(fenAfter) ? after.cp : -after.cp
      setEvalWhite(whiteCp)
      patchMove(ply, { evalAfter: sideToMoveIsWhite(fenAfter) ? -after.cp : after.cp })
    })().catch(() => {})
    pending.current.push(p)
  }

  async function botMove() {
    if (finishedRef.current) return
    const botColor = cfgRef.current.userColor === 'white' ? 'black' : 'white'
    // Guard: only move when it is genuinely the bot's turn, and never run two
    // bot searches at once.
    const turnColor = game.current.turn() === 'w' ? 'white' : 'black'
    if (turnColor !== botColor) {
      console.warn('[botMove] skipped: not bot turn', { turnColor, botColor })
      return
    }
    if (botBusy.current) {
      console.warn('[botMove] skipped: already thinking')
      return
    }
    botBusy.current = true
    setThinking(true)
    try {
      const { opponent } = enginesRef.current
      const remaining = clockRef.current[botColor]
      const movetime = Math.max(150, Math.min(2000, Math.round(remaining / 40)))
      const start = performance.now()
      const r = await opponent.go({ fen: game.current.fen(), movetime })
      const elapsed = performance.now() - start
      if (finishedRef.current || !r.bestMove) return
      // deduct bot clock
      clockRef.current[botColor] -= elapsed
      clockRef.current[botColor] += TIME_CONTROLS[cfgRef.current.timeControl].inc * 1000
      const fenBefore = game.current.fen()
      const mv = game.current.move({
        from: r.bestMove.slice(0, 2),
        to: r.bestMove.slice(2, 4),
        promotion: r.bestMove[4] || 'q',
      })
      const ply = game.current.history().length
      pushMove({
        ply,
        side: botColor,
        san: mv.san,
        uci: uciOf(mv),
        fenBefore,
        fenAfter: game.current.fen(),
        moveTimeMs: Math.round(elapsed),
        timeLeftMs: Math.round(clockRef.current[botColor]),
        label: null,
      })
      setFen(game.current.fen())
      setClocks({ ...clockRef.current })
      flashMove(uciOf(mv))
      sounds.forMove(mv)
      evalAfterBot({ ply, fenAfter: game.current.fen() })

      if (checkGameOver()) return
      switchClockTo(cfgRef.current.userColor)
      moveStart.current = performance.now()
    } finally {
      botBusy.current = false
      setThinking(false)
    }
  }

  function switchClockTo(color) {
    activeRef.current = color
    setActiveColor(color)
  }

  function checkGameOver() {
    const g = game.current
    if (!g.isGameOver()) return false
    let res, term
    if (g.isCheckmate()) {
      res = g.turn() === 'w' ? '0-1' : '1-0'
      term = 'checkmate'
    } else if (g.isStalemate()) {
      res = '1/2-1/2'
      term = 'stalemate'
    } else if (g.isInsufficientMaterial()) {
      res = '1/2-1/2'
      term = 'insufficient material'
    } else if (g.isThreefoldRepetition()) {
      res = '1/2-1/2'
      term = 'repetition'
    } else {
      res = '1/2-1/2'
      term = 'draw'
    }
    endGame(term, res)
    return true
  }

  // The user dropped a piece. Returns true if the move was legal.
  const onDrop = useCallback((from, to) => {
    if (status !== 'playing') return false
    if (activeRef.current !== cfgRef.current.userColor) return false
    let mv
    try {
      mv = game.current.move({ from, to, promotion: 'q' })
    } catch {
      mv = null
    }
    if (!mv) return false

    const elapsed = performance.now() - moveStart.current
    const uc = cfgRef.current.userColor
    clockRef.current[uc] -= elapsed
    clockRef.current[uc] += TIME_CONTROLS[cfgRef.current.timeControl].inc * 1000
    if (clockRef.current[uc] < 0) clockRef.current[uc] = 0

    const ply = game.current.history().length
    const sanMoves = game.current.history()
    const fenAfter = game.current.fen()
    const fenBefore = game.current.history({ verbose: true }).slice(-1)[0].before

    pushMove({
      ply,
      side: uc,
      san: mv.san,
      uci: uciOf(mv),
      fenBefore,
      fenAfter,
      moveTimeMs: Math.round(elapsed),
      timeLeftMs: Math.round(clockRef.current[uc]),
      label: null,
    })
    setFen(fenAfter)
    setClocks({ ...clockRef.current })
    flashMove(uciOf(mv))
    sounds.forMove(mv)
    classifyUserMove({ ply, fenBefore, fenAfter, uci: uciOf(mv), sanMoves })

    if (checkGameOver()) return true
    switchClockTo(cfgRef.current.userColor === 'white' ? 'black' : 'white')
    botMove()
    return true
  }, [status])

  async function endGame(termination, res) {
    if (finishedRef.current) return
    finishedRef.current = true
    sounds.gameEnd()
    stopTick()
    activeRef.current = null
    setActiveColor(null)
    setStatus('finished')
    setThinking(false)

    // Wait for any in-flight classifications so accuracy/stats are complete.
    try {
      await Promise.all(pending.current)
    } catch {}

    // Build final move list from the latest state.
    setMoves((curMoves) => {
      finalize(curMoves, termination, res)
      return curMoves
    })
  }

  async function finalize(curMoves, termination, res) {
    const uc = cfgRef.current.userColor
    const tc = cfgRef.current.timeControl
    const userMoves = curMoves.filter((m) => m.side === uc)
    const accuracy = gameAccuracy(userMoves)

    const userWon = (uc === 'white' && res === '1-0') || (uc === 'black' && res === '0-1')
    const score = res === '1/2-1/2' ? 0.5 : userWon ? 1 : 0

    const before = profile.ratings[tc]
    const after = updateRating(before, botRatingObject(cfgRef.current.botElo), score)

    const sanMoves = curMoves.map((m) => m.san)
    const opening = detectOpening(sanMoves)?.name || 'Irregular'
    const counts = userMoves.reduce(
      (a, m) => {
        if (a[m.label] != null) a[m.label]++
        return a
      },
      { blunder: 0, mistake: 0, inaccuracy: 0, miss: 0 }
    )

    const gameRecord = {
      date: new Date().toISOString(),
      timeControl: tc,
      userColor: uc,
      botElo: cfgRef.current.botElo,
      result: res,
      termination,
      accuracy,
      ratingBefore: before.rating,
      ratingAfter: after.rating,
      opening,
      sanMoves,
      moves: curMoves,
      counts,
      pgn: buildPgn(curMoves, res),
    }

    const newProfile = { ...profile, ratings: { ...profile.ratings, [tc]: after } }
    await saveProfile(newProfile)
    onProfileChange?.(newProfile)
    const saved = await saveGame(gameRecord)
    onGameSaved?.(saved)

    setResult({
      result: res,
      termination,
      accuracy,
      ratingBefore: before.rating,
      ratingAfter: after.rating,
      ratingDelta: after.rating - before.rating,
      counts,
      userWon,
      isDraw: res === '1/2-1/2',
      opening,
      gameId: saved.id,
    })
  }

  const start = useCallback(
    async (tc, color) => {
      await getEngines() // ensure ready
      const { opponent } = enginesRef.current
      const elo = botEloFor(profile.ratings[tc], tc)
      const strength = engineStrengthFor(elo)
      cfgRef.current = { userColor: color, timeControl: tc, botElo: elo, strength }
      finishedRef.current = false
      botBusy.current = false
      pending.current = []
      game.current = new Chess()
      opponent.newGame()
      await opponent.setStrength(strength)

      const base = TIME_CONTROLS[tc].base * 1000
      clockRef.current = { white: base, black: base }
      setClocks({ ...clockRef.current })
      setUserColor(color)
      setTimeControl(tc)
      setBotElo(elo)
      setMoves([])
      setEvalWhite(0)
      setResult(null)
      setLastBadge(null)
      setLastMove(null)
      setFollowLive(true)
      setViewPly(0)
      if (flashTimer.current) clearTimeout(flashTimer.current)
      setFen(game.current.fen())
      setStatus('playing')
      switchClockTo('white')
      startTick()
      moveStart.current = performance.now()

      if (color === 'black') botMove()
    },
    [profile, startTick]
  )

  const resign = useCallback(() => {
    if (status !== 'playing') return
    const uc = cfgRef.current.userColor
    endGame('resignation', uc === 'white' ? '0-1' : '1-0')
  }, [status])

  const backToConfig = useCallback(() => {
    setStatus('config')
    setResult(null)
  }, [])

  // ---- History browsing (game keeps running underneath) ----
  const totalPlies = moves.length
  const goTo = useCallback(
    (ply) => {
      const p = Math.max(0, Math.min(totalPlies, ply))
      setViewPly(p)
      setFollowLive(p >= totalPlies)
    },
    [totalPlies]
  )
  const displayPly = followLive ? totalPlies : viewPly
  const stepBack = useCallback(() => goTo(displayPly - 1), [goTo, displayPly])
  const stepForward = useCallback(() => goTo(displayPly + 1), [goTo, displayPly])
  const goLive = useCallback(() => goTo(totalPlies), [goTo, totalPlies])

  // What the board shows: the live position, or a past one while browsing.
  const displayFen = followLive ? fen : displayPly === 0 ? START_FEN : moves[displayPly - 1]?.fenAfter ?? fen
  const viewedMove = displayPly > 0 ? moves[displayPly - 1] : null

  // Squares to highlight: the move being viewed (while browsing) or the
  // just-played move (live, auto-fades after 2s).
  let highlight = null
  if (!followLive && viewedMove) {
    highlight = { from: viewedMove.uci.slice(0, 2), to: viewedMove.uci.slice(2, 4) }
  } else if (followLive && lastMove) {
    highlight = lastMove
  }

  return {
    displayFen,
    followLive,
    displayPly,
    totalPlies,
    viewedMove,
    highlight,
    stepBack,
    stepForward,
    goLive,
    goTo,
    status,
    fen,
    userColor,
    timeControl,
    clocks,
    activeColor,
    moves,
    evalWhite,
    thinking,
    botElo,
    difficultyLabel: difficultyLabel(profile.ratings[timeControl].rating, botElo),
    result,
    engineReady,
    lastBadge,
    onDrop,
    start,
    resign,
    backToConfig,
    setTimeControl,
    setUserColor,
  }
}

function buildPgn(moves, res) {
  let out = ''
  for (let i = 0; i < moves.length; i += 2) {
    const num = i / 2 + 1
    out += `${num}. ${moves[i].san} `
    if (moves[i + 1]) out += `${moves[i + 1].san} `
  }
  return (out + res).trim()
}
