import { useEffect, useState } from 'react'
import PlayView from './views/PlayView.jsx'
import CoachPlayView from './views/CoachPlayView.jsx'
import Dashboard from './views/Dashboard.jsx'
import ReviewView from './views/ReviewView.jsx'
import LearnView from './views/LearnView.jsx'
import { getProfile, getGames } from './storage/db.js'
import { TIME_CONTROLS } from './lib/timeControls.js'
import { settings, setVoice, setSfx } from './lib/settings.js'
import { cancelSpeech, speechSupported } from './lib/speech.js'
import { primeAudio } from './lib/audio.js'
import { useHotkeys } from './lib/useHotkeys.js'
import ShortcutBar from './components/ShortcutBar.jsx'

export default function App() {
  const [profile, setProfile] = useState(null)
  const [games, setGames] = useState([])
  const [view, setView] = useState('play') // play | learn | insights | review
  const [reviewId, setReviewId] = useState(null)
  const [voiceOn, setVoiceOn] = useState(settings.voice)
  const [sfxOn, setSfxOn] = useState(settings.sfx)

  const toggleVoice = () => {
    primeAudio()
    const next = !voiceOn
    setVoice(next)
    setVoiceOn(next)
    if (!next) cancelSpeech()
  }
  const toggleSfx = () => {
    primeAudio()
    const next = !sfxOn
    setSfx(next)
    setSfxOn(next)
  }

  // Global shortcuts: switch tabs and toggle audio from anywhere.
  useHotkeys({
    1: () => setView('play'),
    2: () => setView('coach'),
    3: () => setView('learn'),
    4: () => setView('insights'),
    m: toggleSfx,
    v: toggleVoice,
  })

  useEffect(() => {
    getProfile().then(setProfile)
    getGames().then(setGames)
  }, [])

  const refreshGames = () => getGames().then(setGames)

  if (!profile) {
    return (
      <div className="app">
        <div className="loading-engine"><span className="dotpulse" /> Loading…</div>
      </div>
    )
  }

  const openReview = (id) => {
    setReviewId(id)
    setView('review')
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">Chess<span>Teacher</span></div>
        <nav className="tabs">
          <button className={view === 'play' ? 'active' : ''} onClick={() => setView('play')}>Play</button>
          <button className={view === 'coach' ? 'active' : ''} onClick={() => setView('coach')}>Coach</button>
          <button className={view === 'learn' ? 'active' : ''} onClick={() => setView('learn')}>Learn</button>
          <button className={view === 'insights' ? 'active' : ''} onClick={() => setView('insights')}>Insights</button>
        </nav>
        <div className="spacer" />
        <div className="audio-toggles">
          {speechSupported() && (
            <button
              className={`audio-btn ${voiceOn ? 'on' : ''}`}
              onClick={toggleVoice}
              title={voiceOn ? 'Coach voice on' : 'Coach voice off'}
            >
              {voiceOn ? '🗣️' : '🔈'} Voice
            </button>
          )}
          <button
            className={`audio-btn ${sfxOn ? 'on' : ''}`}
            onClick={toggleSfx}
            title={sfxOn ? 'Sound effects on' : 'Sound effects off'}
          >
            {sfxOn ? '🔊' : '🔇'} Sound
          </button>
        </div>
        <div className="ratings-chips">
          {Object.values(TIME_CONTROLS).map((t) => (
            <div className="chip" key={t.key}>
              <span className="lbl">{t.name}</span>
              <b>{profile.ratings[t.key].rating}</b>
            </div>
          ))}
        </div>
      </header>

      {view === 'play' && (
        <PlayView
          profile={profile}
          onProfileChange={setProfile}
          onGameSaved={refreshGames}
          onReview={openReview}
        />
      )}
      {view === 'coach' && <CoachPlayView />}
      {view === 'learn' && <LearnView profile={profile} />}
      {view === 'insights' && <Dashboard games={games} profile={profile} onReview={openReview} />}
      {view === 'review' && reviewId != null && (
        <ReviewView gameId={reviewId} onBack={() => setView('insights')} />
      )}

      <ShortcutBar view={view} />
    </div>
  )
}
