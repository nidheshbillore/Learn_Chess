import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { normalizeSan } from '../lib/lessons.js'
import { sounds } from '../lib/audio.js'
import { useHotkeys } from '../lib/useHotkeys.js'
import CoachSpeech from '../components/CoachSpeech.jsx'

// Interactive walkthrough of one opening line. The learner plays the moves for
// `lesson.color`; the coach auto-plays the opponent and narrates throughout.
export default function OpeningTrainer({ lesson, onExit, onPickAnother, onContinue }) {
  const game = useRef(new Chess())
  const [fen, setFen] = useState(game.current.fen())
  const [stepIndex, setStepIndex] = useState(-1) // -1 = intro
  const [phase, setPhase] = useState('intro') // intro | await | show | done
  const [message, setMessage] = useState(lesson.intro)
  const [tone, setTone] = useState('neutral')
  const [lastMove, setLastMove] = useState(null)
  const [hint, setHint] = useState(null) // {from,to} arrow
  const [selected, setSelected] = useState(null)

  // Reset everything when the lesson changes.
  useEffect(() => {
    game.current = new Chess()
    setFen(game.current.fen())
    setStepIndex(-1)
    setPhase('intro')
    setMessage(lesson.intro)
    setTone('neutral')
    setLastMove(null)
    setHint(null)
    setSelected(null)
  }, [lesson])

  const steps = lesson.steps

  const applySan = (san) => {
    const m = game.current.move(san)
    if (m) {
      setFen(game.current.fen())
      setLastMove({ from: m.from, to: m.to })
      sounds.forMove(m)
    }
    return m
  }

  // Enter step i: auto-play opponent moves, pause for the learner's moves.
  const enterStep = useCallback(
    (i) => {
      setHint(null)
      setSelected(null)
      if (i >= steps.length) {
        setStepIndex(i)
        setPhase('done')
        setTone('success')
        setMessage(
          `That’s the main line of the ${lesson.name}! 🎉 Remember the key ideas: ${lesson.ideas.join(' ')} Want to run it again or try another opening?`
        )
        return
      }
      const step = steps[i]
      setStepIndex(i)
      if (step.by === lesson.color) {
        setPhase('await')
        setTone('ask')
        setMessage(step.ask || 'Your move — find the best continuation.')
      } else {
        applySan(step.move)
        setPhase('show')
        setTone('neutral')
        setMessage(step.say)
      }
    },
    [steps, lesson]
  )

  const next = () => {
    if (phase === 'intro') return enterStep(0)
    if (phase === 'show') return enterStep(stepIndex + 1)
  }

  // Figure out the from/to squares of the expected move in the current position.
  const expectedSquares = () => {
    const step = steps[stepIndex]
    if (!step) return null
    const tmp = new Chess(game.current.fen())
    const verbose = tmp.moves({ verbose: true })
    const want = normalizeSan(step.move)
    const m = verbose.find((v) => normalizeSan(v.san) === want)
    return m ? { from: m.from, to: m.to } : null
  }

  // Handle a learner move attempt. Returns true if accepted.
  const tryMove = (from, to) => {
    if (phase !== 'await') return false
    const step = steps[stepIndex]
    let m
    try {
      m = game.current.move({ from, to, promotion: 'q' })
    } catch {
      m = null
    }
    if (!m) return false
    if (normalizeSan(m.san) === normalizeSan(step.move)) {
      // correct
      setFen(game.current.fen())
      setLastMove({ from: m.from, to: m.to })
      sounds.forMove(m)
      setPhase('show')
      setTone('success')
      setMessage('✓ ' + step.say)
      return true
    }
    // wrong move — undo and coach gently
    game.current.undo()
    sounds.err()
    setTone('error')
    setMessage(`Not quite — ${m.san} isn’t the move here. ${step.ask || ''} Try again, or tap “Show me”.`)
    return false
  }

  const onDrop = (from, to) => {
    setSelected(null)
    return tryMove(from, to)
  }
  const onSquareClick = (sq) => {
    if (phase !== 'await') return
    if (selected) {
      const ok = tryMove(selected, sq)
      setSelected(ok ? null : sq === selected ? null : sq)
    } else {
      setSelected(sq)
    }
  }

  const showMe = () => {
    const step = steps[stepIndex]
    applySan(step.move)
    setPhase('show')
    setTone('neutral')
    setMessage(`Here it is: ${step.move}. ${step.say}`)
  }

  const showHint = () => setHint(expectedSquares())

  const restart = () => {
    game.current = new Chess()
    setFen(game.current.fen())
    setLastMove(null)
    setHint(null)
    setSelected(null)
    setStepIndex(-1)
    setPhase('intro')
    setTone('neutral')
    setMessage(lesson.intro)
  }

  // Lesson shortcuts: advance, hint, exit.
  useHotkeys({
    Enter: () => { if (phase === 'intro' || phase === 'show') next() },
    h: () => { if (phase === 'await') showHint() },
    Escape: () => onExit(),
  })

  const arrows = hint ? [[hint.from, hint.to, '#7aa2f7']] : []
  const squareStyles = {
    ...(lastMove
      ? {
          [lastMove.from]: { background: 'rgba(245,200,80,0.45)' },
          [lastMove.to]: { background: 'rgba(245,200,80,0.45)' },
        }
      : {}),
    ...(selected ? { [selected]: { background: 'rgba(122,162,247,0.55)' } } : {}),
  }

  const totalUserSteps = steps.filter((s) => s.by === lesson.color).length
  const doneUserSteps = steps.slice(0, Math.max(0, stepIndex)).filter((s) => s.by === lesson.color).length

  return (
    <div className="learn-layout">
      <div className="board-wrap">
        <div className="learn-board-head">
          <button className="ghost" onClick={onExit}>← Openings</button>
          <span className="learn-progress">You play {lesson.color} · {doneUserSteps}/{totalUserSteps} moves</span>
        </div>
        <Chessboard
          position={fen}
          boardWidth={480}
          onPieceDrop={onDrop}
          onSquareClick={onSquareClick}
          boardOrientation={lesson.color}
          arePiecesDraggable={phase === 'await'}
          customSquareStyles={squareStyles}
          customArrows={arrows}
          customDarkSquareStyle={{ backgroundColor: '#6b7a5a' }}
          customLightSquareStyle={{ backgroundColor: '#e9e6d5' }}
          animationDuration={200}
        />
      </div>

      <div className="side-panel">
        <div className="panel learn-info">
          <h2 style={{ marginBottom: 4 }}>{lesson.name}</h2>
          <div className="sub" style={{ color: 'var(--muted)', fontSize: 13 }}>{lesson.difficulty} · {lesson.summary}</div>
        </div>

        <CoachSpeech message={message} tone={tone} />

        <div className="learn-controls">
          {phase === 'intro' && <button className="primary" onClick={next}>Begin lesson ▶</button>}
          {phase === 'await' && (
            <>
              <button className="ghost" onClick={showHint}>💡 Hint</button>
              <button className="ghost" onClick={showMe}>Show me</button>
            </>
          )}
          {phase === 'show' && <button className="primary" onClick={next}>Next ▶</button>}
          {phase === 'done' && (
            <>
              <button className="primary" onClick={() => onContinue?.(game.current.fen())}>Play on from here ▶</button>
              <button className="ghost" onClick={restart}>↻ Restart</button>
              <button className="ghost" onClick={onPickAnother}>Another opening</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
