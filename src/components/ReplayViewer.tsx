import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'

import { SuspicionIcon } from '@/components/icons'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SeatedTable } from '@/components/SeatedTable'
import { SuspectAvatar } from '@/components/SuspectAvatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { eventLabel, frameAt, type Replay } from '@/lib/replay'
import { parseSuspect, suspectFor } from '@/lib/suspect-avatar'
import { cn } from '@/lib/utils'

const STEP_MS = 1_500
/** Marks it takes for a card to run as hot as it goes, as at the real table. */
const MAX_HEAT = 5

/** A round, one moment at a time. It says who lied only at the end. */
export function ReplayViewer({ replay }: { replay: Replay }) {
  const { t } = useTranslation()
  const last = replay.events.length - 1
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const frame = useMemo(() => frameAt(replay, step), [replay, step])
  const running = playing && step < last

  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => setStep((s) => Math.min(last, s + 1)), STEP_MS)
    return () => clearTimeout(timer)
  }, [running, step, last])

  const go = (to: number) => {
    setPlaying(false)
    setStep(Math.max(0, Math.min(last, to)))
  }
  const label = eventLabel(replay.events[step]!, replay, t)

  return (
    <div className="flex flex-col gap-4">
      <p aria-live={running ? 'off' : 'polite'} className="flex min-h-14 items-center justify-center text-center font-display text-xl text-foreground [overflow-wrap:anywhere]">
        {label}
      </p>
      <SeatedTable
        label={t('replay.table')}
        size="compact"
        meId="0"
        centre={frame.told ? replay.word : t('replay.centre', { round: replay.round })}
        pointing={Object.fromEntries(Object.entries(frame.pointing).map(([from, to]) => [from, String(to)]))}
        seats={replay.players.map((p, i) => {
          const marks = frame.marks[i] ?? 0
          const target = replay.players[frame.pointing[i] ?? -1]
          const clue = frame.clues[i]
          return {
            id: String(i),
            heat: Math.min(1, marks / MAX_HEAT),
            className: frame.told && p.imposter ? 'border-stamp ring-2 ring-stamp' : undefined,
            content: (
              <>
                <SuspectAvatar suspect={parseSuspect(p.face) ?? suspectFor(p.name)} size={36} />
                <div className="flex min-w-0 flex-1 flex-col gap-1 @3xl:group-data-[ring]/table:w-full @3xl:group-data-[ring]/table:items-center">
                  <p className="max-w-full truncate font-medium text-foreground">{p.name}</p>
                  <p className={cn('max-w-full', clue === undefined && 'invisible')}>
                    <span className="evidence-tag max-w-full break-words">{clue || t('clueReveal.noClue')}</span>
                  </p>
                  {target ? (
                    <p className="max-w-full truncate text-xs text-muted-foreground @3xl:group-data-[ring]/table:sr-only">
                      {t('seats.pointsAt', { name: target.name })}
                    </p>
                  ) : null}
                </div>
                <div className="flex w-full flex-wrap gap-2 empty:hidden @3xl:group-data-[ring]/table:justify-center">
                {marks > 0 ? (
                  <Badge variant="outline" className="gap-1 bg-card tabular-nums">
                    <SuspicionIcon className="text-stamp" />
                    {t('clueReveal.suspicionCount', { count: marks })}
                  </Badge>
                ) : null}
                {frame.told && p.imposter ? <Badge className="bg-stamp text-card">{t('replay.imposter')}</Badge> : null}
                </div>
              </>
            ),
          }
        })}
      />
      {frame.told ? (
        <p className="text-center text-base text-foreground">
          {t('replay.words', { word: replay.word || '—', other: replay.imposterWord || '—' })}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button type="button" variant="outline" size="icon" className="size-11" aria-label={t('replay.back')} aria-disabled={step === 0} onClick={() => go(step - 1)}>
          <SkipBack aria-hidden />
        </Button>
        <Button
          type="button"
          className="min-h-11 min-w-32"
          onClick={() => {
            if (step >= last) setStep(0)
            setPlaying(!running)
          }}
        >
          {running ? <Pause aria-hidden /> : <Play aria-hidden />}
          {t(running ? 'replay.pause' : step >= last ? 'replay.again' : 'replay.play')}
        </Button>
        <Button type="button" variant="outline" size="icon" className="size-11" aria-label={t('replay.next')} aria-disabled={step >= last} onClick={() => go(step + 1)}>
          <SkipForward aria-hidden />
        </Button>
        <input
          type="range"
          className="h-11 w-full accent-primary sm:w-64"
          min={0}
          max={last}
          value={step}
          aria-label={t('replay.position')}
          aria-valuetext={t('replay.moment', { now: step + 1, total: last + 1 })}
          onChange={(e) => go(Number(e.target.value))}
        />
      </div>
    </div>
  )
}
