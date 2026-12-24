import { useEffect, useState } from 'react'

/** The time now, twice a second, for countdowns. Stands still at `pausedAt`. */
export function useNow(pausedAt?: number | null): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [])
  return pausedAt ?? now
}

export const secondsLeft = (endsAt: number | null | undefined, now: number) =>
  Math.max(0, Math.ceil(((endsAt ?? now) - now) / 1000))
