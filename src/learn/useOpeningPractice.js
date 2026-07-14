// "Play on from here" — continue a real game from the position an opening
// lesson ended on, against an adaptive bot, with the coach commenting on every
// move. Separate from the scripted lesson: this is free play, no clock/score.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { getEngines } from '../engine/engineManager.js'
import { classifyMove, scoreToCp, winPct } from '../lib/classify.js'
import { moveInfo, buildExplanation } from '../lib/coach.js'
import { botEloFor, engineStrengthFor } from '../lib/adaptive.js'
import { sounds } from '../lib/audio.js'
import { speak } from '../lib/speech.js'

const uciOf = (m) => m.from + m.to + (m.promotion || '')
const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const ANALYSIS_MS = 500

export function useOpeningPractice({ startFen, userColor, profile, openingName }) {
  const intro = `Good — that's the ${openingName}. Now let's play it out! I'll keep coaching every move. Here we go.`
  const [fen, setFen] = useState(startFen)
  const [coach, setCoach] = useState({ message: intro, tone: 'neutral' })
  const [lastMove, setLastMove] = useState(null)
  const [thinking, setThinking] = useState(false)
  const [status, setStatus] = useState('playing')
  const [activeIsUser, setActiveIsUser] = useState(false)

  const game = useRef(new Chess(startFen))
  const engines = useRef(null)
  const turnRef = useRef(null)
  const finishedRef = useRef(false)
  const userChar = userColor === 'white' ? 'w' : 'b'

  const say = (message, tone = 'neutral') => {
    setCoach({ message, tone })
    return speak(message)
  }

  useEffect(() => {
    let alive = true
    ;(async () => {
      const e = await getEngines()
      if (!alive) return
      engines.current = e
      e.opponent.newGame()
      const ratingObj = profile?.ratings?.rapid || { rating: 1200, rd: 200, vol: 0.06 }
      await e.opponent.setStrength(engineStrengthFor(botEloFor(ratingObj, 'rapid')))
      say(intro)
      if (game.current.turn() === userChar) {
        turnRef.current = 'user'
        setActiveIsUser(true)
      } else {
        botMove()
      }
    })()
    return () => {
      alive = false
      finishedRef.current = true
    }
  }, [])

  async function analyze(fenStr) {
    const { analyst } = engines.current
    const r = await analyst.go({ fen: fenStr, movetime: ANALYSIS_MS })
    return { cp: scoreToCp(r), bestMove: r.bestMove }
  }

  const flash = (mv) => setLastMove({ from: mv.from, to: mv.to })

  const onDrop = useCallback(
    (from, to) => {
      if (status !== 'playing' || turnRef.current !== 'user') return false
      let mv
      try {
        mv = game.current.move({ from, to, promotion: 'q' })
      } catch {
        mv = null
      }
      if (!mv) return false
      turnRef.current = null
      setActiveIsUser(false)
      const fenBefore = game.current.history({ verbose: true }).slice(-1)[0].before
      const fenAfter = game.current.fen()
      setFen(fenAfter)
      flash(mv)
      sounds.forMove(mv)
      runAfterUserMove({ fenBefore, fenAfter, uci: uciOf(mv) })
      return true
    },
    [status]
  )

  async function runAfterUserMove(args) {
    await coachUserMove(args) // resolves after the explanation has been delivered
    if (checkOver() || finishedRef.current) return
    await new Promise((r) => setTimeout(r, 350))
    if (finishedRef.current) return
    await botMove()
  }

  async function coachUserMove({ fenBefore, fenAfter, uci }) {
    try {
      const before = await analyze(fenBefore)
      const afterRaw = await analyze(fenAfter)
      const moverAfterCp = -afterRaw.cp
      const res = classifyMove({ best: { cp: before.cp, move: before.bestMove }, after: { cp: moverAfterCp }, played: uci, isBook: false })
      const oppReply = afterRaw.bestMove ? moveInfo(fenAfter, afterRaw.bestMove) : null
      const expl = buildExplanation({ label: res.label, winBefore: winPct(before.cp), winAfter: winPct(moverAfterCp), oppReply, evalAfter: moverAfterCp })
      const head =
        res.label === 'best' || res.label === 'great' ? 'Nice.' : res.label === 'good' ? 'Good.' : res.label === 'inaccuracy' ? 'A bit inaccurate.' : res.label === 'mistake' ? 'That’s a mistake.' : res.label === 'blunder' ? 'Careful — that’s a blunder.' : 'Okay.'
      await say(`${head} ${expl.join(' ')}`, res.kind === 'error' ? 'error' : 'success')
    } catch {}
  }

  async function botMove() {
    if (finishedRef.current) return
    setThinking(true)
    turnRef.current = 'coach'
    const { opponent } = engines.current
    const r = await opponent.go({ fen: game.current.fen(), movetime: 600 })
    if (finishedRef.current || !r.bestMove) {
      setThinking(false)
      return
    }
    const mv = game.current.move({ from: r.bestMove.slice(0, 2), to: r.bestMove.slice(2, 4), promotion: r.bestMove[4] || 'q' })
    setFen(game.current.fen())
    flash(mv)
    sounds.forMove(mv)
    setThinking(false)
    await narrateBot(mv, game.current.fen())
    if (checkOver()) return
    turnRef.current = 'user'
    setActiveIsUser(true)
  }

  async function narrateBot(mv, fenAfter) {
    let s = `I'll play ${mv.san}`
    if ((mv.flags.includes('c') || mv.flags.includes('e')) && mv.captured) s += `, taking your ${PIECE[mv.captured] || 'piece'}`
    s += mv.san.includes('#') ? ' — checkmate!' : mv.san.includes('+') ? ' — check' : '.'
    try {
      const after = await analyze(fenAfter) // from your perspective (your move next)
      if (after.cp <= -150) s += ' I’m pushing for an edge here.'
      else if (after.cp >= 150) s += ' You’re doing well, though.'
      else s += ' Still roughly balanced.'
    } catch {}
    say(s)
  }

  function checkOver() {
    if (!game.current.isGameOver()) return false
    finishedRef.current = true
    setStatus('over')
    turnRef.current = null
    setActiveIsUser(false)
    sounds.gameEnd()
    let v
    if (game.current.isCheckmate()) v = game.current.turn() === userChar ? 'Checkmate — I got you this time. Run it again?' : 'Checkmate — you won! Excellent. Play again?'
    else v = 'It’s a draw. Want to try again?'
    say(v)
    return true
  }

  const restart = useCallback(() => {
    game.current = new Chess(startFen)
    finishedRef.current = false
    setFen(startFen)
    setLastMove(null)
    setStatus('playing')
    say(`Back to the ${openingName}. Let's play it out again.`)
    if (game.current.turn() === userChar) {
      turnRef.current = 'user'
      setActiveIsUser(true)
    } else {
      botMove()
    }
  }, [startFen])

  return { fen, coach, lastMove, thinking, status, activeIsUser, userColor, onDrop, restart }
}
