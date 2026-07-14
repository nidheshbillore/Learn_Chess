// Tiny persisted audio preferences. Read directly by the speech/sound helpers;
// the header toggles mirror these into React state for the button labels.
const read = (k, d) => {
  const v = localStorage.getItem(k)
  return v == null ? d : v === 'on'
}

export const settings = {
  voice: read('snd-voice', true), // coach text-to-speech
  sfx: read('snd-sfx', true), // move/capture sound effects
}

export function setVoice(on) {
  settings.voice = !!on
  localStorage.setItem('snd-voice', on ? 'on' : 'off')
}

export function setSfx(on) {
  settings.sfx = !!on
  localStorage.setItem('snd-sfx', on ? 'on' : 'off')
}
