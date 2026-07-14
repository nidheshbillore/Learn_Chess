import { useEffect, useRef } from 'react'

// Minimal hotkey hook. Pass a map of key -> handler.
//   - single letters/digits are matched lowercase: 'r', 'n', '1'
//   - special keys use their event names: 'Enter', 'Escape', 'ArrowLeft', etc.
// Ignores keystrokes while typing in a field or when a modifier is held, and
// only preventDefault()s keys it actually handles. The map is read fresh on
// every keypress, so no dependency array is needed.
export function useHotkeys(map) {
  const ref = useRef(map)
  ref.current = map
  useEffect(() => {
    const handler = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      const fn = ref.current[key]
      if (fn) {
        e.preventDefault()
        fn(e)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
}
