import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { getGame, updateGame } from '../storage/db.js'
import { getEngines } from '../engine/engineManager.js'
import { classifyMove, scoreToCp, gameAccuracy, winPct, LABELS } from '../lib/classify.js'
import { isBookMove } from '../lib/openings.js'
import { uciToSan, moveInfo, buildExplanation, moveDecorations } from '../lib/coach.js'
import { useHotkeys } from '../lib/useHotkeys.js'
import EvalGraph from '../components/EvalGraph.jsx'
import CoachPanel from '../components/CoachPanel.jsx'
import Legend from '../components/Legend.jsx'

export default function ReviewView({ gameId, onBack }) {
  const [game, setGame] = useState(null)
  const [ply, setPly] = useState(0) // 0 = start position
  const [analyzing, setAnalyzing] = useState(false)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    getGame(gameId).then((g) => {
      setGame(g)
      setPly(g?.moves?.length || 0)
    })
  }, [gameId])

  // FEN at the given ply (0 = start).
  const fen = useMemo(() => {
    if (!game) return new Chess().fen()
    if (ply === 0) return new Chess().fen()
    return game.moves[ply - 1].fenAfter
  }, [game, ply])

  useHotkeys({
    ArrowLeft: () => setPly((p) => Math.max(0, p - 1)),
    ArrowRight: () => setPly((p) => Math.min(game?.moves.length || 0, p + 1)),
    Home: () => setPly(0),
    End: () => setPly(game?.moves.length || 0),
    Escape: () => onBack(),
  })

  if (!game) return <div className="empty">Loading game…</div>

  const move = ply > 0 ? game.moves[ply - 1] : null
  const evalSeries = [0, ...game.moves.map((m) => clampCp(m.evalAfter ?? 0))]
  const deco = move ? moveDecorations(move) : { arrows: [], styles: {} }
  const isUserMove = move && move.side === game.userColor

  async function deepAnalyze() {
    setAnalyzing(true)
    const { analyst } = await getEngines()
    const moves = game.moves.map((m) => ({ ...m }))
    const sanMoves = game.moves.map((m) => m.san)
    const DEPTH_MS = 1200
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i]
      const before = await analyst.go({ fen: m.fenBefore, movetime: DEPTH_MS })
      const after = await analyst.go({ fen: m.fenAfter, movetime: DEPTH_MS })
      const beforeCp = scoreToCp(before) // mover perspective
      const moverAfterCp = -scoreToCp(after)
      const isBook = isBookMove(sanMoves, i)
      const res = classifyMove({
        best: { cp: beforeCp, move: before.bestMove },
        after: { cp: moverAfterCp },
        played: m.uci,
        isBook,
      })

      // Move feedback at deep depth (about the move played; no alternatives).
      const winBefore = winPct(beforeCp)
      const winAfter = winPct(moverAfterCp)
      const playedSan = uciToSan(m.fenBefore, m.uci)
      const oppReply = after.bestMove ? moveInfo(m.fenAfter, after.bestMove) : null
      const isUser = m.side === game.userColor
      const explanation = isUser
        ? buildExplanation({ label: res.label, winBefore, winAfter, oppReply, evalAfter: moverAfterCp })
        : []
      Object.assign(m, res, {
        winBefore: Math.round(winBefore),
        winAfter: Math.round(winAfter),
        playedSan,
        oppReplySan: oppReply?.san || null,
        explanation,
      })
      // store eval in white perspective for the graph
      const whiteAfter = m.fenAfter.split(' ')[1] === 'w' ? scoreToCp(after) : -scoreToCp(after)
      m.evalAfter = whiteAfter
      setProgress(Math.round(((i + 1) / moves.length) * 100))
    }
    const userMoves = moves.filter((mm) => mm.side === game.userColor)
    const counts = userMoves.reduce(
      (a, mm) => { if (a[mm.label] != null) a[mm.label]++; return a },
      { blunder: 0, mistake: 0, inaccuracy: 0, miss: 0 }
    )
    const updated = { ...game, moves, counts, accuracy: gameAccuracy(userMoves), deep: true }
    await updateGame(updated)
    setGame(updated)
    setAnalyzing(false)
  }

  return (
    <div className="review-layout">
      <div>
        <button className="ghost" onClick={onBack} style={{ marginBottom: 12 }}>← Back</button>
        <Chessboard
          position={fen}
          arePiecesDraggable={false}
          boardOrientation={game.userColor}
          customDarkSquareStyle={{ backgroundColor: '#6b7a5a' }}
          customLightSquareStyle={{ backgroundColor: '#e9e6d5' }}
          customSquareStyles={deco.styles}
          customArrows={deco.arrows}
        />
        <div className="review-nav">
          <button className="ghost" onClick={() => setPly(0)}>⏮</button>
          <button className="ghost" onClick={() => setPly((p) => Math.max(0, p - 1))}>←</button>
          <button className="ghost" onClick={() => setPly((p) => Math.min(game.moves.length, p + 1))}>→</button>
          <button className="ghost" onClick={() => setPly(game.moves.length)}>⏭</button>
        </div>
        <Legend />
      </div>

      <div className="side-panel">
        <div className="panel" style={{ padding: 14 }}>
          <h3 style={{ marginBottom: 6 }}>{game.opening}</h3>
          <div className="sub" style={{ color: 'var(--muted)', fontSize: 13 }}>
            {game.userColor} vs {game.botElo} · accuracy {game.accuracy}%{game.deep ? ' · deep' : ''}
          </div>
          <EvalGraph series={evalSeries} current={ply} onPick={setPly} />
        </div>

        {move ? (
          <CoachPanel
            coach={move}
            status="idle"
            title={`${isUserMove ? 'Your move' : 'Opponent'} · ${Math.ceil(ply / 2)}${ply % 2 ? '.' : '...'} ${move.san}`}
            emptyText="No grade yet — run deep analysis to coach this move."
          />
        ) : (
          <div className="move-detail">
            <div className="sub" style={{ color: 'var(--muted)' }}>Starting position. Use ← → to step through the game.</div>
          </div>
        )}

        <MiniMoveList moves={game.moves} currentPly={ply} onPick={setPly} />

        <button className="primary" disabled={analyzing} onClick={deepAnalyze}>
          {analyzing ? `Deep analysis… ${progress}%` : game.deep ? 'Re-run deep analysis' : 'Run deep analysis'}
        </button>
      </div>
    </div>
  )
}

function MiniMoveList({ moves, currentPly, onPick }) {
  const rows = []
  for (let i = 0; i < moves.length; i += 2) rows.push([moves[i], moves[i + 1]])
  return (
    <div className="movelist" style={{ maxHeight: 200 }}>
      <table>
        <tbody>
          {rows.map(([w, b], idx) => (
            <tr key={idx}>
              <td className="num">{idx + 1}.</td>
              <td>{w && <Cell m={w} cur={currentPly === w.ply} onPick={onPick} />}</td>
              <td>{b && <Cell m={b} cur={currentPly === b.ply} onPick={onPick} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function Cell({ m, cur, onPick }) {
  const meta = m.label ? LABELS[m.label] : null
  return (
    <span className={`mv ${cur ? 'current' : ''}`} onClick={() => onPick(m.ply)}>
      {m.san}
      {meta?.kind === 'error' && <span className="tag-dot" style={{ background: meta.color }} />}
    </span>
  )
}

const clampCp = (cp) => Math.max(-1200, Math.min(1200, cp || 0))
