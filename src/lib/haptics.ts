import type { BuzzLevel } from './sound-settings.ts'

/** Milliseconds on, off, on… One shape for each event, so a hand learns them. See docs/SOUND.md. */
export const BUZZES = {
  tick: [12],
  warn: [40, 60, 40],
  flip: [8],
  clue: [18, 30, 8],
  suspicion: [10, 40, 10, 40, 10],
  vote: [35],
  reveal: [15, 50, 15, 50, 60],
  win: [25, 40, 25, 40, 90],
  lose: [90, 60, 40],
} as const satisfies Record<string, readonly number[]>

export type BuzzId = keyof typeof BUZZES

/** Strong lengthens the buzzes and leaves the gaps, so the shape stays the same. */
export function buzzPattern(id: BuzzId, level: BuzzLevel): number[] {
  if (level === 'off') return []
  return BUZZES[id].map((ms, i) => (level === 'strong' && i % 2 === 0 ? ms * 2 : ms))
}

export const canBuzz = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

export function buzz(id: BuzzId, level: BuzzLevel): void {
  const pattern = buzzPattern(id, level)
  if (pattern.length > 0 && canBuzz()) navigator.vibrate(pattern)
}
