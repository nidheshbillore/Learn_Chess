import { LABELS } from '../lib/classify.js'

// Pairs of (white, black) moves with a colored dot for their classification.
export default function MoveList({ moves, currentPly, onSelect }) {
  const rows = []
  for (let i = 0; i < moves.length; i += 2) {
    rows.push([moves[i], moves[i + 1]])
  }
  return (
    <div className="movelist">
      <table>
        <tbody>
          {rows.map(([w, b], idx) => (
            <tr key={idx}>
              <td className="num">{idx + 1}.</td>
              <td>{w && <MoveCell m={w} active={w.ply === currentPly} onSelect={onSelect} />}</td>
              <td>{b && <MoveCell m={b} active={b.ply === currentPly} onSelect={onSelect} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MoveCell({ m, active, onSelect }) {
  const meta = m.label ? LABELS[m.label] : null
  const showDot = meta && meta.kind === 'error'
  return (
    <span className={`mv ${active ? 'current' : ''}`} onClick={() => onSelect?.(m.ply)}>
      {m.san}
      {showDot && <span className="tag-dot" style={{ background: meta.color }} title={meta.name} />}
    </span>
  )
}
