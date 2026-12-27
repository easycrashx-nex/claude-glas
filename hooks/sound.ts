import type { ThemeSound } from 'claude-code'

// Two soft glass tones the desktop app plays by itself, once the person turns
// the speaker in the title bar on. `done` settles, `ask` rises and stays open.
export const SOUND: ThemeSound = {
  cues: {
    done: {
      reverb: 0.35,
      layers: [
        { wave: 'bell', notes: ['E5', 'A5'], step: 0.16, gain: 0.3, attack: 0.008, release: 1.4, filter: { type: 'lowpass', hz: 4200 } },
        { wave: 'sine', notes: ['A4'], gain: 0.16, attack: 0.06, release: 1.6 },
      ],
    },
    ask: {
      reverb: 0.25,
      layers: [
        { wave: 'bell', notes: ['A5', 'B5', 'E6'], step: 0.13, gain: 0.3, attack: 0.008, release: 0.9, filter: { type: 'lowpass', hz: 5200 } },
      ],
    },
  },
}
