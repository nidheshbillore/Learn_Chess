import { GLYPH } from '../lib/captured.js'

// Shows the pieces a player has captured (i.e. the opponent's lost pieces),
// with a material-advantage badge when this player is ahead.
//   pieces:     array of piece-type letters (the captured side's pieces)
//   pieceColor: 'white' | 'black' — color of those captured pieces
//   advantage:  positive number shown as "+N" when this player leads
export default function CapturedTray({ pieces, pieceColor, advantage }) {
  return (
    <div className="captured-tray">
      <span className={`captured-pieces ${pieceColor}`}>
        {pieces.map((t, i) => (
          <span key={i} className="cap-piece">{GLYPH[t]}</span>
        ))}
      </span>
      {advantage > 0 && <span className="material-adv">+{advantage}</span>}
    </div>
  )
}
