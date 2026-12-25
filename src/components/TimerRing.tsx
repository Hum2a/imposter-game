import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { secondsLeft, useNow } from '@/hooks/useSecondsLeft'
import { buzz } from '@/lib/haptics'
import { ringLeft, timerCue, URGENT_SECONDS } from '@/lib/timer-cue'
import { cn } from '@/lib/utils'
import { useSfx } from '@/sfx/use-sfx'

const R = 20
const ROUND = 2 * Math.PI * R

type TimerRingProps = {
  label: string
  endsAt: number | null | undefined
  pausedAt?: number | null
  /** The clock's full length in seconds. Left out, the ring starts full when it first appears. */
  total?: number
  /** This player still has something to do: warn them with sound and a buzz too. */
  mine?: boolean
}

/** The one countdown. Calm until ten seconds, then the colour, pulse, sound and buzz arrive together. */
export function TimerRing({ label, endsAt, pausedAt, total, mine = false }: TimerRingProps) {
  const { t } = useTranslation()
  const { play, sfxEnabled } = useSfx()
  const left = secondsLeft(endsAt, useNow(pausedAt))
  const [clock, setClock] = useState({ endsAt, length: left })
  if (clock.endsAt !== endsAt) setClock({ endsAt, length: left })

  const paused = pausedAt != null
  const urgent = endsAt != null && left <= URGENT_SECONDS
  const cue = mine && !paused && endsAt != null ? timerCue(left) : null

  useEffect(() => {
    if (!cue) return
    play('tick')
    if (sfxEnabled) buzz(cue === 'warn' ? 40 : 12)
    // Once per second, not again when sound is switched on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue, left])

  return (
    <div className="inline-flex items-center gap-2 text-foreground">
      <span role="timer" aria-label={`${label} ${left}s`} className={cn('relative grid size-13 place-items-center', urgent && !paused && 'timer-urgent')}>
        <svg aria-hidden viewBox="0 0 48 48" className="absolute inset-0 size-full -rotate-90">
          <circle cx="24" cy="24" r={R} className="fill-card stroke-muted stroke-[5]" />
          <circle
            cx="24"
            cy="24"
            r={R}
            strokeDasharray={ROUND}
            strokeDashoffset={ROUND * (1 - ringLeft(left, total ?? clock.length))}
            className={cn('fill-none stroke-[5] motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500 motion-safe:ease-linear', urgent ? 'stroke-destructive' : 'stroke-primary')}
          />
        </svg>
        <span aria-hidden className={cn('relative font-mono text-lg font-bold tabular-nums', urgent && 'text-destructive')}>
          {endsAt == null ? '…' : left}
        </span>
      </span>
      <span aria-hidden className="text-sm text-muted-foreground">
        {label}
      </span>
      <span role="status" className="sr-only">
        {urgent && left > 0 ? t('clock.hurry', { count: URGENT_SECONDS }) : ''}
      </span>
    </div>
  )
}
