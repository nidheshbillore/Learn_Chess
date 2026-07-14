import { useState } from 'react'
import { Chessboard } from 'react-chessboard'
import { useOpeningPractice } from './useOpeningPractice.js'
import CoachSpeech from '../components/CoachSpeech.jsx'

// Free-play continuation from an opening's final position, with live coaching.
export default function OpeningContinue({ startFen, userColor, openingName, profile, onExit }) {
  const p = useOpeningPractice({ startFen, userColor, profile, openingName })
  const [selected, setSelected] = useState(null)

  const canMove = p.status === 'playing' && p.activeIsUser

  const onSquareClick = (sq) => {
    if (!canMove) return
    if (selected) {
      const ok = p.onDrop(selected, sq)
      setSelected(ok ? null : sq === selected ? null : sq)
    } else {
      setSelected(sq)
    }
  }
  const handleDrop = (s, t) => {
    setSelected(null)
    return p.onDrop(s, t)
  }

  const squareStyles = {
    ...(p.lastMove
      ? { [p.lastMove.from]: { background: 'rgba(245,200,80,0.45)' }, [p.lastMove.to]: { background: 'rgba(245,200,80,0.45)' } }
      : {}),
    ...(selected ? { [selected]: { background: 'rgba(122,162,247,0.55)' } } : {}),
  }

  return (
    <div className="learn-layout">
      <div className="board-wrap">
        <div className="learn-board-head">
          <button className="ghost" onClick={onExit}>← Lessons</button>
          <span className="learn-progress">
            {p.thinking ? 'Coach thinking…' : p.status === 'over' ? 'Game over' : canMove ? 'Your move' : 'Coach to move'}
          </span>
        </div>
        <Chessboard
          position={p.fen}
          boardWidth={480}
          onPieceDrop={handleDrop}
          onSquareClick={onSquareClick}
          boardOrientation={userColor}
          arePiecesDraggable={canMove}
          customSquareStyles={squareStyles}
          customDarkSquareStyle={{ backgroundColor: '#6b7a5a' }}
          customLightSquareStyle={{ backgroundColor: '#e9e6d5' }}
          animationDuration={150}
        />
      </div>

      <div className="side-panel">
        <div className="panel learn-info">
          <h2 style={{ marginBottom: 4 }}>{openingName} — play on</h2>
          <div className="sub" style={{ color: 'var(--muted)', fontSize: 13 }}>
            Free game from the opening, coached move by move.
          </div>
        </div>

        <CoachSpeech message={p.coach.message} tone={p.coach.tone} autoSpeak={false} />

        <div className="learn-controls">
          <button className="ghost" onClick={p.restart}>↻ Restart</button>
          <button className="ghost" onClick={onExit}>Done</button>
        </div>
      </div>
    </div>
  )
}
