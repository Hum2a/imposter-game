import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type TransitionEvent,
} from 'react'

import type { Phase } from '@/types/game'
import { cn } from '@/lib/utils'

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/** Longer than the 300ms fade; only used when `transitionend` never arrives. */
const FADE_FALLBACK_MS = 600

type PhaseScreenTransitionProps = {
  phase: Phase
  children: (phase: Phase) => ReactNode
}

/**
 * Every change of phase looks the same: the old screen lifts away and the next is dealt from below. Respects reduced motion.
 */
export function PhaseScreenTransition({ phase, children }: PhaseScreenTransitionProps) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [displayed, setDisplayed] = useState(phase)
  const [status, setStatus] = useState<'shown' | 'hiding' | 'showing'>('shown')
  const targetPhase = useRef(phase)

  useEffect(() => {
    targetPhase.current = phase
  }, [phase])

  useEffect(() => {
    if (phase === displayed) return
    if (prefersReducedMotion) {
      queueMicrotask(() => {
        setDisplayed(phase)
        setStatus('shown')
      })
      return
    }
    queueMicrotask(() => setStatus('hiding'))
  }, [phase, displayed, prefersReducedMotion])

  useLayoutEffect(() => {
    if (status !== 'showing') return
    const id = requestAnimationFrame(() => setStatus('shown'))
    return () => cancelAnimationFrame(id)
  }, [status, displayed])

  const showTarget = () => {
    setDisplayed(targetPhase.current)
    setStatus('showing')
  }

  useEffect(() => {
    if (status !== 'hiding') return
    const id = window.setTimeout(showTarget, FADE_FALLBACK_MS)
    return () => window.clearTimeout(id)
  }, [status])

  const onOpacityTransitionEnd = (e: TransitionEvent<HTMLDivElement>) => {
    // Opacity fades inside the screen bubble up here too.
    if (e.target !== e.currentTarget || e.propertyName !== 'opacity') return
    if (prefersReducedMotion || status !== 'hiding') return
    showTarget()
  }

  return (
    <div
      data-phase-screen
      className={cn(
        'flex min-h-0 flex-1 flex-col motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:ease-out',
        // The old screen's buttons must not act while it fades out.
        status === 'hiding' && 'pointer-events-none -translate-y-3 opacity-0',
        status === 'showing' && 'translate-y-6 opacity-0 !transition-none',
        status === 'shown' && 'opacity-100'
      )}
      onTransitionEnd={onOpacityTransitionEnd}
    >
      {children(displayed)}
    </div>
  )
}
