import { useEffect, useState } from 'react'

/** Counts up to `total`, one at a time, calling `onStep` each time. Starts finished when `still`. */
export function useStaggeredCount(total: number, stepMs: number, still: boolean, onStep?: () => void) {
  const [count, setCount] = useState(still ? Infinity : 0)
  const done = count >= total

  useEffect(() => {
    if (done) return
    const timer = window.setTimeout(() => {
      setCount((c) => c + 1)
      onStep?.()
    }, stepMs)
    return () => window.clearTimeout(timer)
  }, [count, done, stepMs, onStep])

  return { count, done, finish: () => setCount(Infinity) }
}
