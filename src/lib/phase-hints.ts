import type { Phase } from '../types/game'

const KEY = 'imposter-hints-seen'
export const HINT_PHASES = [
  'clue_write',
  'clue_reveal',
  'discussion',
  'voting',
  'defence',
  'final_guess',
] as const satisfies readonly Phase[]

function seenPhases(): string[] {
  try {
    const seen: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(seen) ? seen : []
  } catch {
    return []
  }
}

export function hintIsNew(phase: Phase): boolean {
  return (HINT_PHASES as readonly string[]).includes(phase) && !seenPhases().includes(phase)
}

export function markHintsSeen(phases: readonly Phase[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...seenPhases(), ...phases])]))
  } catch {
    /* storage blocked: the tip shows again next time */
  }
}
