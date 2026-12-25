import type { Phase } from '@/types/game'

import type { Note } from './synth.ts'

/** Four bars of eighth notes, then round again. */
export const STEPS = 32

export type Mood = 'lounge' | 'sneak' | 'talk' | 'tense'

export type Tune = {
  /** Eighth notes a minute. */
  pace: number
  /** Long–short instead of even pairs. */
  swing: boolean
  /** Note names, `.` for a rest. */
  bass: string
  lead: string
  /** x is a tap, X a harder one. */
  taps: string
}

export const TUNES: Record<Mood, Tune> = {
  // Waiting for everybody: a lazy walking bass.
  lounge: {
    pace: 184,
    swing: true,
    bass: 'D2 . F2 . A2 . C3 . G2 . B2 . D3 . F2 . C2 . E2 . G2 . B2 . A2 . C#3 . E3 . G2 .',
    lead: '. . . F4 . A4 . . . . . . B4 . A4 G4 . . . E4 . G4 . . . . . . . . C#4 E4',
    taps: '. . X x . . X x . . X x . . X x . . X x . . X x . . X x . . X x',
  },
  // Writing: tiptoes, with plenty of holes.
  sneak: {
    pace: 208,
    swing: true,
    bass: 'D2 . . . A2 . . . D2 . . . G#2 . . . G2 . . . D3 . . . A2 . . . C#3 . . .',
    lead: '. . D4 . . F4 . . . . D4 . . G#4 . G4 . . . . . . . . . . A4 . G#4 . . .',
    taps: 'x . . . x . . . x . . . x . x . x . . . x . . . x . . . x . x x',
  },
  // Clues are out: something to talk over.
  talk: {
    pace: 196,
    swing: false,
    bass: 'D2 . D2 . . F2 . . D2 . D2 . . C2 . . D2 . D2 . . F2 . . G2 . G2 . . A2 . .',
    lead: '. . . . . . . . . . . . . . . . A3 . . . C4 . . . . . . . . . . .',
    taps: 'x . X . x . X . x . X . x . X . x . X . x . X . x . X . x . X x',
  },
  // Voting: a heartbeat that will not resolve.
  tense: {
    pace: 224,
    swing: false,
    bass: 'D2 D2 . . D2 D2 . . D2 D2 . . D2 D2 . . D#2 D#2 . . D#2 D#2 . . D2 D2 . . C#2 C#2 . .',
    lead: 'A3 . . . . . . . G#3 . . . . . . . A3 . . . . . . . A#3 . . . G#3 . . .',
    taps: 'x x x x x x x x x x x x x x x x x x x x x x x x x x x x X x X x',
  },
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function noteHz(name: string): number {
  const found = /^([A-G]#?)(\d)$/.exec(name)
  if (!found) throw new Error(`Not a note: ${name}`)
  const midi = NAMES.indexOf(found[1]!) + (Number(found[2]) + 1) * 12
  return 440 * 2 ** ((midi - 69) / 12)
}

const split = (line: string) => line.trim().split(/\s+/)

/** Seconds from one step to the next. */
export function stepLength(mood: Mood, step: number): number {
  const { pace, swing } = TUNES[mood]
  const even = 60 / pace
  return swing ? even * (step % 2 === 0 ? 1.24 : 0.76) : even
}

/** The notes that start on a step. The lead sits out every other time round, so the loop wears slower. */
export function notesAt(mood: Mood, step: number, round: number): Note[] {
  const tune = TUNES[mood]
  const at = step % STEPS
  const notes: Note[] = []
  const bass = split(tune.bass)[at]!
  const lead = split(tune.lead)[at]!
  const tap = split(tune.taps)[at]!
  if (bass !== '.') notes.push({ voice: 'bass', hz: noteHz(bass), long: 0.42, loud: 0.34 })
  if (lead !== '.' && round % 2 === 1) {
    notes.push({ voice: mood === 'talk' || mood === 'tense' ? 'pad' : 'pluck', hz: noteHz(lead), long: mood === 'talk' || mood === 'tense' ? 1.4 : 0.34, loud: 0.13 })
  }
  if (tap !== '.') notes.push({ voice: 'hat', hz: 6500, long: 0.04, loud: tap === 'X' ? 0.07 : 0.035 })
  return notes
}

/** Null is silence: the verdict has the room to itself. */
export function moodFor(phase: Phase): Mood | null {
  switch (phase) {
    case 'lobby':
      return 'lounge'
    case 'clue_write':
      return 'sneak'
    case 'clue_reveal':
    case 'discussion':
      return 'talk'
    case 'reveal':
      return null
    default:
      return 'tense'
  }
}
