import { RotateCcw, ThumbsDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SuspectAvatar } from '@/components/SuspectAvatar'
import { Button } from '@/components/ui/button'
import { parseSuspect } from '@/lib/suspect-avatar'
import { cn } from '@/lib/utils'

const SEATS = [
  { key: 'one', face: 's:01131', place: 'left-[2%] top-[3%]' },
  { key: 'two', face: 's:52212', place: 'right-[2%] top-[3%]' },
  { key: 'three', face: 's:35563', place: 'left-[2%] bottom-[3%]' },
  { key: 'four', face: 's:23354', place: 'right-[2%] bottom-[3%]' },
] as const

const SUSPECT = 3
const STEP_MS = 500
/** Four clues, three marks of suspicion, then the verdict. */
const LAST_STEP = SEATS.length + 4

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A whole round in four seconds. Plays once, then holds the last frame. */
export function SuspectTable({ className }: { className?: string }) {
  const { t } = useTranslation()
  const [still] = useState(reducedMotion)
  const [step, setStep] = useState(still ? LAST_STEP : 0)
  const done = step >= LAST_STEP

  useEffect(() => {
    if (done) return
    const timer = window.setTimeout(() => setStep((s) => s + 1), STEP_MS)
    return () => window.clearTimeout(timer)
  }, [step, done])

  const marks = Math.min(3, Math.max(0, step - SEATS.length))

  return (
    <div className={cn('flex flex-col items-center gap-3', className)}>
      <div role="img" aria-label={t('site.heroLabel')} className="relative aspect-square w-full sm:aspect-[5/4] max-w-md">
        <div className="absolute inset-x-[12%] inset-y-[20%] rounded-[50%] border-[10px] border-rail bg-felt shadow-[inset_0_6px_24px_rgb(0_0_0/0.45),0_16px_30px_-12px_rgb(0_0_0/0.5)]" />
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="max-w-[46%] text-center font-display text-lg leading-tight text-felt-ink sm:text-xl">
            {t(done ? 'site.heroVerdict' : marks > 0 ? 'site.heroSuspicion' : 'site.heroClues')}
          </p>
        </div>
        {SEATS.map((seat, i) => {
          const suspect = i === SUSPECT
          return (
            <div
              key={seat.key}
              className={cn(
                'absolute flex w-[38%] flex-col items-center gap-1 rounded-lg border bg-card px-2 py-2 text-card-foreground shadow-[0_4px_0_var(--card-edge)] transition-colors duration-150 motion-reduce:transition-none',
                seat.place,
                suspect && marks > 0 && 'border-stamp'
              )}
            >
              <SuspectAvatar suspect={parseSuspect(seat.face)!} size={44} />
              <span className="text-sm font-medium">{t(`site.heroName.${seat.key}`)}</span>
              <span className="flex h-8 items-center">
                {step > i ? (
                  <span className="evidence-tag text-sm motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-75">
                    {t(`site.heroClue.${seat.key}`)}
                  </span>
                ) : null}
              </span>
              {suspect && marks > 0 ? (
                <span className="absolute -right-2 -top-3 flex items-center gap-1 rounded-full bg-destructive px-2 py-1 text-xs font-semibold text-destructive-foreground">
                  <ThumbsDown className="size-3" aria-hidden />
                  {marks}
                </span>
              ) : null}
              {suspect && done ? (
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="stamp bg-card text-base motion-safe:animate-stamp sm:text-lg">{t('site.heroStamp')}</span>
                </span>
              ) : null}
            </div>
          )
        })}
      </div>
      {still ? null : (
        <Button
          type="button"
          variant="ghost"
          className={cn('min-h-11', !done && 'invisible')}
          onClick={() => setStep(0)}
        >
          <RotateCcw aria-hidden />
          {t('site.heroReplay')}
        </Button>
      )}
    </div>
  )
}
