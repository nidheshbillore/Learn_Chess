import { useState } from 'react'
import { OPENING_LESSONS } from '../lib/lessons.js'
import { useHotkeys } from '../lib/useHotkeys.js'
import OpeningTrainer from '../learn/OpeningTrainer.jsx'
import OpeningContinue from '../learn/OpeningContinue.jsx'
import CoordinateTrainer from '../learn/CoordinateTrainer.jsx'

// Learn tab: a menu of modules → opening lessons or the board-vision drill.
export default function LearnView({ profile }) {
  const [view, setView] = useState('menu') // menu | openings | opening | continue | vision

  // Esc backs out of the openings list (trainers handle their own Esc).
  useHotkeys({ Escape: () => { if (view === 'openings') setView('menu') } })
  const [lesson, setLesson] = useState(null)
  const [continueFen, setContinueFen] = useState(null)

  if (view === 'opening' && lesson) {
    return (
      <OpeningTrainer
        lesson={lesson}
        onExit={() => setView('openings')}
        onPickAnother={() => setView('openings')}
        onContinue={(fen) => { setContinueFen(fen); setView('continue') }}
      />
    )
  }
  if (view === 'continue' && lesson && continueFen) {
    return (
      <OpeningContinue
        startFen={continueFen}
        userColor={lesson.color}
        openingName={lesson.name}
        profile={profile}
        onExit={() => setView('openings')}
      />
    )
  }
  if (view === 'vision') {
    return <CoordinateTrainer onExit={() => setView('menu')} />
  }
  if (view === 'openings') {
    return (
      <div>
        <button className="ghost" onClick={() => setView('menu')} style={{ marginBottom: 16 }}>← Modules</button>
        <h2 style={{ marginBottom: 4 }}>Opening lessons</h2>
        <p className="sub" style={{ color: 'var(--muted)', marginTop: 0 }}>
          Pick an opening. Your coach walks you through it move by move — you play your side.
        </p>
        <div className="lesson-grid">
          {OPENING_LESSONS.map((l) => (
            <button key={l.id} className="lesson-card" onClick={() => { setLesson(l); setView('opening') }}>
              <div className="lesson-card-head">
                <span className="lesson-name">{l.name}</span>
                <span className={`pill diff-${l.difficulty.toLowerCase()}`}>{l.difficulty}</span>
              </div>
              <div className="lesson-color">You play {l.color}</div>
              <div className="lesson-summary">{l.summary}</div>
            </button>
          ))}
        </div>
      </div>
    )
  }

  // menu
  return (
    <div>
      <h2>Learning modules</h2>
      <p className="sub" style={{ color: 'var(--muted)', marginTop: 0 }}>
        Guided practice with a coach that talks you through every step.
      </p>
      <div className="module-grid">
        <button className="module-card" onClick={() => setView('openings')}>
          <div className="module-icon">♚</div>
          <div className="module-title">Openings</div>
          <div className="module-desc">
            Learn the ideas behind {OPENING_LESSONS.length} classic openings — not just the moves, but <em>why</em>.
          </div>
        </button>
        <button className="module-card" onClick={() => setView('vision')}>
          <div className="module-icon">⚡</div>
          <div className="module-title">Board Vision</div>
          <div className="module-desc">
            A timed name-the-square drill that trains you to see the board instantly and think faster.
          </div>
        </button>
      </div>
    </div>
  )
}
