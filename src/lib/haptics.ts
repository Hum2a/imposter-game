/** Vibrates for this many milliseconds; skipped when reduced-motion is preferred. */
export function buzz(ms: number): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  } catch {
    /* ignore */
  }
  navigator.vibrate(ms)
}

/** Short tap for vote confirm. */
export const lightVoteHaptic = () => buzz(12)
