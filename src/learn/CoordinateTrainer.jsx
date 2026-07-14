import { useEffect, useRef, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import { sounds } from '../lib/audio.js'
import { useHotkeys } from '../lib/useHotkeys.js'
import CoachSpeech from '../components/CoachSpeech.jsx'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8']
const ROUND_SECONDS = 30
const BEST_KEY = 'ct-best'

const randomSquare = () => FILES[(Math.random() * 8) | 0] + RANKS[(Math.random() * 8) | 0]

// Timed coordinate drill: a square name flashes, you click it as fast as you can.
// Builds the board awareness that lets you calculate quickly.
export default function CoordinateTrainer({ onExit }) {
  const [orientation, setOrientation] = useState('white')
  const [running, setRunning] = useState(false)
  const [target, setTarget] = useState(null)
  const [score, setScore] = useState(0)
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS)
  const [flash, setFlash] = useState(null) // {square, ok}
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY) || 0))
  const [message, setMessage] = useState(
    "Board vision drill! I’ll call out a square — click it as fast as you can. Files are letters a–h (left→right from White’s side); ranks are numbers 1–8 (bottom→top). Pick a side and hit Start."
  )
  const [tone, setTone] = useState('neutral')
  const tick = useRef(null)

  useEffect(() => () => clearInterval(tick.current), [])

  const start = () => {
    setScore(0)
    setTimeLeft(ROUND_SECONDS)
    setRunning(true)
    setTarget(randomSquare())
    setTone('ask')
    setMessage('Go! Click the square I name above the board.')
    clearInterval(tick.current)
    tick.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(tick.current)
          finish()
          return 0
        }
        return t - 1
      })
    }, 1000)
  }

  const finish = () => {
    setRunning(false)
    setTarget(null)
    setScore((s) => {
      setBest((b) => {
        const nb = Math.max(b, s)
        localStorage.setItem(BEST_KEY, String(nb))
        return nb
      })
      setTone(s >= 20 ? 'success' : 'neutral')
      setMessage(
        s >= 25
          ? `${s} correct — outstanding board vision! 🔥`
          : s >= 15
            ? `${s} correct — solid! Try the other colour to train both viewpoints.`
            : `${s} correct. Keep at it — picture the a1 corner (dark) as your anchor and count from there.`
      )
      return s
    })
  }

  const onSquareClick = (sq) => {
    if (!running || !target) return
    if (sq === target) {
      sounds.ok()
      setScore((s) => s + 1)
      setFlash({ square: sq, ok: true })
      setTarget(randomSquare())
    } else {
      sounds.err()
      setFlash({ square: sq, ok: false })
    }
    setTimeout(() => setFlash(null), 220)
  }

  useHotkeys({
    Enter: () => (running ? finish() : start()),
    Escape: () => onExit(),
  })

  const squareStyles = flash
    ? { [flash.square]: { background: flash.ok ? 'rgba(58,171,92,0.6)' : 'rgba(214,61,61,0.6)' } }
    : {}

  return (
    <div className="learn-layout">
      <div className="board-wrap">
        <div className="learn-board-head">
          <button className="ghost" onClick={onExit}>← Modules</button>
          <button
            className="ghost"
            onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
            disabled={running}
          >
            ⟳ {orientation === 'white' ? 'White' : 'Black'} view
          </button>
        </div>

        <div className={`ct-target ${running ? 'live' : ''}`}>
          {running ? target : '—'}
        </div>

        <Chessboard
          position="8/8/8/8/8/8/8/8 w - - 0 1"
          boardWidth={480}
          boardOrientation={orientation}
          arePiecesDraggable={false}
          onSquareClick={onSquareClick}
          showBoardNotation={!running}
          customSquareStyles={squareStyles}
          customDarkSquareStyle={{ backgroundColor: '#6b7a5a' }}
          customLightSquareStyle={{ backgroundColor: '#e9e6d5' }}
        />
      </div>

      <div className="side-panel">
        <div className="panel">
          <h2 style={{ marginBottom: 4 }}>Board Vision</h2>
          <div className="sub" style={{ color: 'var(--muted)', fontSize: 13 }}>
            Name-the-square speed drill ({ROUND_SECONDS}s)
          </div>
          <div className="ct-stats">
            <div><div className="v">{score}</div><div className="l">Score</div></div>
            <div><div className="v">{running ? timeLeft : ROUND_SECONDS}s</div><div className="l">Time</div></div>
            <div><div className="v">{best}</div><div className="l">Best</div></div>
          </div>
        </div>

        <CoachSpeech message={message} tone={tone} />

        <div className="learn-controls">
          {!running && <button className="primary" onClick={start}>{score ? 'Play again' : 'Start'}</button>}
          {running && <button className="ghost" onClick={finish}>Stop</button>}
        </div>
      </div>
    </div>
  )
}
