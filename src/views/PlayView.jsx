import { useState } from 'react'
import { Chessboard } from 'react-chessboard'
import { usePlay } from '../play/usePlay.js'
import { TIME_CONTROLS } from '../lib/timeControls.js'
import { botEloFor, difficultyLabel } from '../lib/adaptive.js'
import { expectedScore } from '../lib/glicko2.js'
import { botRatingObject } from '../lib/adaptive.js'
import EvalBar from '../components/EvalBar.jsx'
import Clock from '../components/Clock.jsx'
import MoveList from '../components/MoveList.jsx'
import CapturedTray from '../components/CapturedTray.jsx'
import CoachPanel from '../components/CoachPanel.jsx'
import Legend from '../components/Legend.jsx'
import { LABELS } from '../lib/classify.js'
import { capturedFromFen } from '../lib/captured.js'
import { moveDecorations } from '../lib/coach.js'
import { useHotkeys } from '../lib/useHotkeys.js'

export default function PlayView({ profile, onProfileChange, onGameSaved, onReview }) {
  const play = usePlay({ profile, onProfileChange, onGameSaved })
  const [tc, setTc] = useState('rapid')
  const [color, setColor] = useState('white')
  const [selected, setSelected] = useState(null)

  // Interaction is only allowed on the live position (not while browsing history).
  const canMove = play.status === 'playing' && play.followLive && play.activeColor === play.userColor

  // Click-to-move: first click selects, second attempts the move.
  const onSquareClick = (square) => {
    if (!canMove) return
    if (selected) {
      const ok = play.onDrop(selected, square)
      setSelected(ok ? null : square === selected ? null : square)
    } else {
      setSelected(square)
    }
  }
  const handleDrop = (s, t) => {
    setSelected(null)
    return play.onDrop(s, t)
  }

  // Board decorations. For a graded move of yours that's in focus, draw the
  // played-move arrow colored by its grade. Otherwise just a soft amber
  // highlight for the last/viewed move. Selection sits on top.
  const focusMove = play.displayPly > 0 ? play.moves[play.displayPly - 1] : null
  const focusUserGraded = focusMove && focusMove.side === play.userColor && focusMove.label
  let deco = { arrows: [], styles: {} }
  if (focusUserGraded) {
    deco = moveDecorations(focusMove)
  } else if (play.highlight) {
    deco = {
      arrows: [],
      styles: {
        [play.highlight.from]: { background: 'rgba(245, 200, 80, 0.5)' },
        [play.highlight.to]: { background: 'rgba(245, 200, 80, 0.5)' },
      },
    }
  }
  const squareStyles = { ...deco.styles, ...(selected ? { [selected]: { background: 'rgba(122,162,247,0.55)' } } : {}) }

  const startGame = () => {
    if (!play.engineReady) return
    const c = color === 'random' ? (Math.floor(performance.now()) % 2 ? 'white' : 'black') : color
    play.start(tc, c)
  }

  // Play shortcuts: browse history, start, resign, new game — no board-play keys.
  useHotkeys({
    ArrowLeft: () => play.stepBack(),
    ArrowRight: () => play.stepForward(),
    ArrowDown: () => play.goLive(),
    Enter: () => { if (play.status === 'config') startGame() },
    r: () => { if (play.status === 'playing') play.resign() },
    n: () => { if (play.status === 'finished') play.backToConfig() },
  })

  if (play.status === 'config') {
    return (
      <ConfigScreen
        profile={profile}
        tc={tc}
        setTc={setTc}
        color={color}
        setColor={setColor}
        engineReady={play.engineReady}
        onStart={startGame}
      />
    )
  }

  const orientation = play.userColor
  const topColor = orientation === 'white' ? 'black' : 'white'
  const botLabel = `Bot · ${play.botElo}`

  // Captured pieces from the position currently shown (updates while browsing).
  const cap = capturedFromFen(play.displayFen)
  const trayFor = (playerColor) =>
    playerColor === 'white'
      ? { pieces: cap.blackLost, pieceColor: 'black', advantage: Math.max(0, cap.advantage) }
      : { pieces: cap.whiteLost, pieceColor: 'white', advantage: Math.max(0, -cap.advantage) }

  const vm = play.viewedMove
  const browsing = !play.followLive

  // Which move's coaching to show: the one being browsed (if it's yours), else
  // your most recent move.
  const userMoves = play.moves.filter((m) => m.side === play.userColor)
  const latestUserMove = userMoves[userMoves.length - 1] || null
  const showingViewedUser = browsing && vm && vm.side === play.userColor
  const coachMove = showingViewedUser ? vm : latestUserMove
  const coachTitle = showingViewedUser
    ? `Your move ${plyLabel(vm.ply)} ${vm.san}`
    : latestUserMove
      ? `Your last move · ${latestUserMove.san}`
      : 'Your move'
  const browsingOpp = browsing && vm && vm.side !== play.userColor

  return (
    <div className="play-layout">
      <EvalBar evalWhite={play.evalWhite} orientation={orientation} />

      <div className="board-wrap">
        <Clock ms={play.clocks[topColor]} active={play.activeColor === topColor} label={topColor === play.userColor ? 'You' : botLabel} />
        <CapturedTray {...trayFor(topColor)} />
        <Chessboard
          position={play.displayFen}
          onPieceDrop={handleDrop}
          onSquareClick={onSquareClick}
          boardOrientation={orientation}
          arePiecesDraggable={canMove}
          customSquareStyles={squareStyles}
          customArrows={deco.arrows}
          customDarkSquareStyle={{ backgroundColor: '#6b7a5a' }}
          customLightSquareStyle={{ backgroundColor: '#e9e6d5' }}
          animationDuration={150}
        />
        <CapturedTray {...trayFor(orientation)} />
        <Clock ms={play.clocks[orientation]} active={play.activeColor === orientation} label="You" />
        <Legend />
      </div>

      <div className="side-panel">
        {browsingOpp ? (
          <div className="coach">
            <div className="coach-head">
              <span className="coach-title">Opponent · {plyLabel(vm.ply)} {vm.san}</span>
            </div>
            <div className="coach-pending">
              They moved <span className="from-to">{vm.uci.slice(0, 2)}→{vm.uci.slice(2, 4)}</span>. Step to one of your moves for coaching.
            </div>
          </div>
        ) : (
          <CoachPanel coach={coachMove} status={play.thinking ? 'thinking' : 'idle'} title={coachTitle} />
        )}

        <MoveList moves={play.moves} currentPly={play.displayPly} onSelect={play.goTo} />

        <div className="nav-row">
          <button className="ghost" onClick={play.stepBack} disabled={play.displayPly === 0} title="Previous move">←</button>
          <button
            className={`ghost ${browsing ? '' : 'live-on'}`}
            onClick={play.goLive}
            disabled={!browsing}
            title="Jump to the live position"
          >
            {browsing ? 'Go Live' : '● Live'}
          </button>
          <button className="ghost" onClick={play.stepForward} disabled={!browsing} title="Next move">→</button>
        </div>

        <div className="controls-row">
          {play.status === 'playing' ? (
            <button className="ghost" onClick={play.resign}>Resign</button>
          ) : (
            <button className="ghost" onClick={play.backToConfig}>New game</button>
          )}
        </div>
      </div>

      {play.result && (
        <ResultModal
          result={play.result}
          onRematch={play.backToConfig}
          onReview={() => onReview(play.result.gameId)}
        />
      )}
    </div>
  )
}

function plyLabel(ply) {
  const n = Math.ceil(ply / 2)
  return `${n}${ply % 2 ? '.' : '...'}`
}

function ConfigScreen({ profile, tc, setTc, color, setColor, engineReady, onStart }) {
  const rating = profile.ratings[tc]
  const elo = botEloFor(rating, tc)
  const label = difficultyLabel(rating.rating, elo)
  const winChance = Math.round(expectedScore(rating, botRatingObject(elo)) * 100)
  return (
    <div className="config panel">
      <h2>New game</h2>
      <h3>Time control</h3>
      <div className="opt-grid">
        {Object.values(TIME_CONTROLS).map((t) => (
          <div key={t.key} className={`opt ${tc === t.key ? 'sel' : ''}`} onClick={() => setTc(t.key)}>
            <div className="big">{t.name}</div>
            <div className="sub">{t.blurb}</div>
            <div className="sub">{profile.ratings[t.key].rating}</div>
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
        <div>
          Opponent: <b>{elo}</b> · <span className="diff">{label}</span>
        </div>
        <div className="sub" style={{ color: 'var(--muted)' }}>~{winChance}% win chance</div>
      </div>

      <button className="primary" style={{ width: '100%' }} disabled={!engineReady} onClick={onStart}>
        {engineReady ? 'Start game' : 'Loading engine…'}
      </button>
      <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 12 }}>
        The bot is always set a little above your current rating, so every game stretches you.
      </p>
    </div>
  )
}

function ResultModal({ result, onRematch, onReview }) {
  const verdict = result.isDraw ? 'Draw' : result.userWon ? 'You won' : 'You lost'
  const up = result.ratingDelta >= 0
  return (
    <div className="overlay">
      <div className="result-card">
        <div className="verdict">{verdict}</div>
        <div className="sub" style={{ color: 'var(--muted)', marginBottom: 10 }}>
          by {result.termination} · {result.opening}
        </div>
        <div className={`delta ${up ? 'up' : 'down'}`}>
          {result.ratingBefore} → {result.ratingAfter} ({up ? '+' : ''}{result.ratingDelta})
        </div>
        <div className="acc-big">{result.accuracy}%</div>
        <div className="sub" style={{ color: 'var(--muted)' }}>accuracy</div>
        <div className="stat-row">
          {['blunder', 'mistake', 'miss', 'inaccuracy'].map((k) => (
            <div className="s" key={k}>
              <div className="v" style={{ color: LABELS[k].color }}>{result.counts[k]}</div>
              <div className="l">{LABELS[k].plural}</div>
            </div>
          ))}
        </div>
        <div className="result-actions">
          <button className="ghost" onClick={onReview}>Review game</button>
          <button className="primary" onClick={onRematch}>Play again</button>
        </div>
      </div>
    </div>
  )
}
