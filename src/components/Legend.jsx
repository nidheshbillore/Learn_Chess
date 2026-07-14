import { LABELS } from '../lib/classify.js'

// Compact color key for the move grades.
const ITEMS = [
  ['Best', LABELS.best.color],
  ['Good', LABELS.good.color],
  ['Okay', LABELS.book.color],
  ['Inaccuracy', LABELS.inaccuracy.color],
  ['Mistake', LABELS.mistake.color],
  ['Miss', LABELS.miss.color],
  ['Blunder', LABELS.blunder.color],
]

export default function Legend() {
  return (
    <div className="legend">
      {ITEMS.map(([name, color]) => (
        <span className="legend-item" key={name}>
          <span className="legend-swatch" style={{ background: color }} />
          {name}
        </span>
      ))}
    </div>
  )
}
