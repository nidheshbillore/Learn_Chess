import { useEffect } from 'react'
import { speak } from '../lib/speech.js'

// The talking coach: an avatar + a message bubble that re-animates whenever the
// message changes — and speaks the line aloud (if voice is enabled).
// autoSpeak: when true (default) the bubble speaks itself on each change. The
// coach game sets this false and drives speech itself, so it can hold the bot's
// reply until the spoken explanation finishes.
export default function CoachSpeech({ message, tone = 'neutral', autoSpeak = true }) {
  useEffect(() => {
    if (autoSpeak) speak(message)
  }, [message, autoSpeak])

  return (
    <div className="coach-speech">
      <div className="coach-avatar">♞</div>
      {/* key on message so the bubble fades in fresh each time it changes */}
      <div className={`coach-bubble tone-${tone}`} key={message}>
        {message}
      </div>
    </div>
  )
}
