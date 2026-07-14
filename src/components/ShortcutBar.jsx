import { GLOBAL_SHORTCUTS, VIEW_SHORTCUTS } from '../lib/shortcuts.js'

// Always-visible shortcut index pinned to the bottom of the screen.
export default function ShortcutBar({ view }) {
  const items = [...GLOBAL_SHORTCUTS, ...(VIEW_SHORTCUTS[view] || [])]
  return (
    <div className="shortcut-bar">
      {items.map((it, i) => (
        <span className="sc" key={i}>
          {it.keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
          <span className="sc-label">{it.label}</span>
        </span>
      ))}
    </div>
  )
}
