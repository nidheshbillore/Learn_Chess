import { useState } from 'react'
import { Chessboard } from 'react-chessboard'
import { useCoachGame } from '../play/useCoachGame.js'
import { formatClock } from '../lib/timeControls.js'
import { LABELS } from '../lib/classify.js'
import { useHotkeys } from '../lib/useHotkeys.js'
import CoachSpeech from '../components/CoachSpeech.jsx'

const TIME_PRESETS = [
  { sec: 30, label: '30s' },
  { sec: 60, label: '1 min' },
  { sec: 120, label: '2 min' },
  { sec: 180, label: '3 min' },
  { sec: 300, label: '5 min' },
]

export default function CoachPlayView() {
  const cg = useCoachGame()
  const [sec, setSec] = useState(60)
  const [color, setColor] = useState('white')
  const [selected, setSelected] = useState(null)

  const canMove = cg.status === 'playing' && cg.activeIsUser

  const startGame = () => {
    if (!cg.engineReady) return
    const c = color === 'random' ? (Math.floor(performance.now()) % 2 ? 'white' : 'black') : color
    cg.start(sec, c)
  }

  useHotkeys({
    Enter: () => { if (cg.status === 'config') startGame() },
    z: () => { if (cg.canRewind) cg.rewind() },
    r: () => { if (cg.status === 'playing') cg.endSession() },
    n: () => { if (cg.status === 'over') cg.backToConfig() },
  })

  const onSquareClick = (sq) => {
    if (!canMove) return
    if (selected) {
      const ok = cg.onDrop(selected, sq)
      setSelected(ok ? null : sq === selected ? null : sq)
    } else {
      setSelected(sq)
    }
  }
  const handleDrop = (s, t) => {
    setSelected(null)
    return cg.onDrop(s, t)
  }

  if (cg.status === 'config') {
    return (
      <div className="config panel">
        <h2>Play with Coach</h2>
        <p className="sub" style={{ color: 'var(--muted)', marginTop: 0 }}>
          A relaxed game where I talk through every move — yours and mine. You get a fresh clock each move.
        </p>

        <h3>Time per move</h3>
        <div className="opt-grid" style={{ gridTemplateColumns: 'repeat(5,1fr)' }}>
          {TIME_PRESETS.map((t) => (
            <div key={t.sec} className={`opt ${sec === t.sec ? 'sel' : ''}`} onClick={() => setSec(t.sec)}>
              <div className="big">{t.label}</div>
            </div>
          ))}
        </div>

        <h3>Play as</h3>
        <div className="color-row" style={{ marginBottom: 22 }}>
          {['white', 'black', 'random'].map((c) => (
            <div key={c} className={`opt ${color === c ? 'sel' : ''}`} onClick={() => setColor(c)}>
              <div className="big" style={{ textTransform: 'capitalize' }}>{c}</div>
            </div>
          ))}
        </div>

        <div className="preview-line">
          <div>Per-move clock resets every turn.</div>
          <div className="sub" style={{ color: 'var(--muted)' }}>Over-time → −10% time + score penalty</div>
        </div>

        <button className="primary" style={{ width: '100%' }} disabled={!cg.engineReady} onClick={startGame}>
          {cg.engineReady ? 'Start coached game' : 'Loading engine…'}
        </button>
      </div>
    )
  }

  const orientation = cg.userColor
  const low = cg.msLeft < cg.budgetMs * 0.25
  const out = cg.msLeft <= 0
  const squareStyles = {
    ...(cg.lastMove
      ? { [cg.lastMove.from]: { background: 'rgba(245,200,80,0.45)' }, [cg.lastMove.to]: { background: 'rgba(245,200,80,0.45)' } }
      : {}),
    ...(selected ? { [selected]: { background: 'rgba(122,162,247,0.55)' } } : {}),
  }

  return (
    <div className="learn-layout">
      <div className="board-wrap">
        <div className={`permove-clock ${cg.activeIsUser ? 'active' : ''} ${low ? 'low' : ''} ${out ? 'out' : ''}`}>
          <div className="pm-label">
            {cg.thinking ? 'Coach thinking…' : cg.activeIsUser ? (out ? 'OUT OF TIME' : 'Your move') : 'Coach to move'}
          </div>
          <div className="pm-time">{formatClock(cg.msLeft)}</div>
          <div className="pm-budget">budget {Math.round(cg.budgetMs / 1000)}s / move</div>
        </div>
        <Chessboard
          position={cg.fen}
          boardWidth={480}
          onPieceDrop={handleDrop}
          onSquareClick={onSquareClick}
          boardOrientation={orientation}
          arePiecesDraggable={canMove}
          customSquareStyles={squareStyles}
          customDarkSquareStyle={{ backgroundColor: '#6b7a5a' }}
          customLightSquareStyle={{ backgroundColor: '#e9e6d5' }}
          animationDuration={150}
        />
      </div>

      <div className="side-panel">
        <CoachSpeech message={cg.coach.message} tone={cg.coach.tone} autoSpeak={false} />

        <div className="panel scorecard">
          <div className="scorecard-top">
            <div className="score-big">{cg.score}</div>
            <div className="l">points</div>
          </div>
          <div className="score-stats">
            <div><div className="v">{cg.breakdown.length}</div><div className="l">Your moves</div></div>
            <div><div className="v">{avg(cg.breakdown)}%</div><div className="l">Avg acc.</div></div>
            <div><div className="v">{cg.timeouts}</div><div className="l">Timeouts</div></div>
            <div><div className="v">{Math.round(cg.budgetMs / 1000)}s</div><div className="l">Budget</div></div>
          </div>
          {cg.breakdown.length > 0 && (
            <div className="score-rows">
              {cg.breakdown.slice(-5).reverse().map((m) => (
                <div className="score-row" key={m.ply}>
                  <span className="sr-move">{m.san}</span>
                  <span className="sr-badge" style={{ background: LABELS[m.label]?.color }}>{LABELS[m.label]?.name}</span>
                  <span className="sr-time">{Math.round(m.timeMs / 100) / 10}s{m.timedOut ? ' ⏰' : ''}</span>
                  <span className={`sr-pts ${m.points >= 0 ? 'pos' : 'neg'}`}>{m.points >= 0 ? '+' : ''}{m.points}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="controls-row">
          {cg.status === 'playing' ? (
            <>
              <button className="ghost" onClick={cg.rewind} disabled={!cg.canRewind}>↶ Rewind</button>
              <button className="ghost" onClick={cg.endSession}>End</button>
            </>
          ) : (
            <button className="primary" onClick={cg.backToConfig}>New coached game</button>
          )}
        </div>
      </div>
    </div>
  )
}

function avg(b) {
  if (!b.length) return 0
  return Math.round(b.reduce((a, m) => a + m.accuracy, 0) / b.length)
}
