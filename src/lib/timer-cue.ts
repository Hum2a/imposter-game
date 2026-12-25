export const URGENT_SECONDS = 10

/** What a countdown should do as it reaches a second: one warning at ten, then a tick for each of the last five. */
export function timerCue(left: number): 'warn' | 'tick' | null {
  if (left === URGENT_SECONDS) return 'warn'
  return left >= 1 && left <= 5 ? 'tick' : null
}

/** How much of the ring is left, 0 to 1. Added time can push a clock past its usual length. */
export function ringLeft(left: number, total: number): number {
  return total > 0 ? Math.min(1, Math.max(0, left / total)) : 0
}
