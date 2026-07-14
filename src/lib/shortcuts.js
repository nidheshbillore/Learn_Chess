// Single source of truth for the shortcut index shown in the bottom bar.
// (The actual handlers live in App / the views, using the same keys.)
export const GLOBAL_SHORTCUTS = [
  { keys: ['1'], label: 'Play' },
  { keys: ['2'], label: 'Coach' },
  { keys: ['3'], label: 'Learn' },
  { keys: ['4'], label: 'Insights' },
  { keys: ['M'], label: 'Sound' },
  { keys: ['V'], label: 'Voice' },
]

export const VIEW_SHORTCUTS = {
  play: [
    { keys: ['←', '→'], label: 'Browse moves' },
    { keys: ['↓'], label: 'Go live' },
    { keys: ['Enter'], label: 'Start' },
    { keys: ['R'], label: 'Resign' },
    { keys: ['N'], label: 'New game' },
  ],
  coach: [
    { keys: ['Enter'], label: 'Start' },
    { keys: ['Z'], label: 'Rewind' },
    { keys: ['R'], label: 'End' },
    { keys: ['N'], label: 'New game' },
  ],
  learn: [
    { keys: ['Enter'], label: 'Next / Begin' },
    { keys: ['H'], label: 'Hint' },
    { keys: ['Esc'], label: 'Back' },
  ],
  insights: [],
  review: [
    { keys: ['←', '→'], label: 'Step' },
    { keys: ['Home', 'End'], label: 'First / Last' },
    { keys: ['Esc'], label: 'Back' },
  ],
}
