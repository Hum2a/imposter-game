import type { Note } from './synth.ts'

const run = (hz: number[], gap: number, note: Omit<Note, 'hz' | 'at'>): Note[] =>
  hz.map((h, i) => ({ ...note, hz: h, at: i * gap }))

/** What each moment sounds like. */
export const CUES = {
  /** Somebody sits down. */
  join: run([523, 784], 0.09, { voice: 'pluck', long: 0.22, loud: 0.3 }),
  /** Your clue slides under. */
  clue: [
    { voice: 'noise', hz: 900, to: 3200, long: 0.14, loud: 0.35 },
    { voice: 'thud', hz: 190, to: 90, at: 0.12, long: 0.12, loud: 0.4 },
  ],
  /** A card turns over. */
  flip: [
    { voice: 'noise', hz: 2400, to: 1200, long: 0.07, loud: 0.3 },
    { voice: 'pluck', hz: 330, at: 0.03, long: 0.08, loud: 0.14 },
  ],
  /** An eyebrow goes up. */
  suspicion: [
    { voice: 'horn', hz: 233, to: 220, long: 0.16, loud: 0.13 },
    { voice: 'horn', hz: 233, to: 175, at: 0.18, long: 0.3, loud: 0.15 },
  ],
  /** The rubber stamp. */
  vote: [
    { voice: 'thud', hz: 170, to: 48, long: 0.2, loud: 0.75 },
    { voice: 'noise', hz: 700, long: 0.06, loud: 0.4 },
  ],
  /** A new part of the round. */
  round: run([294, 440, 587], 0.08, { voice: 'pluck', long: 0.26, loud: 0.26 }),
  /** A drum roll into the verdict. */
  reveal: [
    ...Array.from({ length: 14 }, (_, i): Note => ({ voice: 'noise', hz: 420, at: i * 0.055, long: 0.05, loud: 0.08 + i * 0.018 })),
    { voice: 'thud', hz: 150, to: 45, at: 0.8, long: 0.35, loud: 0.7 },
  ],
  win: [
    ...run([523, 659, 784, 1047], 0.11, { voice: 'horn', long: 0.24, loud: 0.3 }),
    { voice: 'horn', hz: 1047, at: 0.5, long: 0.6, loud: 0.3 },
    { voice: 'horn', hz: 784, at: 0.5, long: 0.6, loud: 0.2 },
  ],
  lose: [
    ...run([294, 277, 262], 0.26, { voice: 'horn', long: 0.24, loud: 0.3 }),
    { voice: 'horn', hz: 247, to: 220, at: 0.78, long: 0.8, loud: 0.32 },
  ],
  tick: [{ voice: 'pluck', hz: 980, long: 0.06, loud: 0.35 }],
  warn: run([784, 784], 0.16, { voice: 'pluck', long: 0.14, loud: 0.34 }),
} as const satisfies Record<string, readonly Note[]>

export type CueId = keyof typeof CUES
