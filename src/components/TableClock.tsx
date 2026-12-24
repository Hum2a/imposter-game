import { useTranslation } from 'react-i18next'
import { Pause } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { secondsLeft, useNow } from '@/hooks/useSecondsLeft'
import type { ClientMessage, GameState } from '@/types/game'

const TIMED = ['clue_write', 'discussion', 'voting', 'defence', 'final_guess']
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

type TableClockProps = {
  gameState: GameState
  isHost: boolean
  send: (msg: ClientMessage) => void
}

/** Tells everyone the table is paused, and lets the host pause or add time. */
export function TableClock({ gameState, isHost, send }: TableClockProps) {
  const { t } = useTranslation()
  if (!TIMED.includes(gameState.phase)) return null
  const paused = gameState.pausedAt != null
  if (!paused && !isHost) return null
  return (
    <section
      aria-label={t('clock.label')}
      className={
        paused
          ? 'mx-auto mt-4 flex w-[calc(100%-2rem)] max-w-2xl flex-wrap items-center gap-3 rounded-xl border-2 border-primary bg-card px-4 py-3'
          : 'mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-2xl flex-wrap justify-center gap-2'
      }
    >
      {paused ? <PausedNotice endsAt={gameState.pauseEndsAt} /> : null}
      {isHost ? (
        <>
          {paused ? (
            <Button type="button" className="min-h-11" onClick={() => send({ type: 'RESUME' })}>
              {t('clock.resume')}
            </Button>
          ) : gameState.canPause ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => send({ type: 'PAUSE' })}
            >
              {t('clock.pause')}
            </Button>
          ) : null}
          {gameState.canExtend ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => send({ type: 'EXTEND_CLOCK' })}
            >
              {t('clock.extend')}
            </Button>
          ) : null}
        </>
      ) : null}
    </section>
  )
}

function PausedNotice({ endsAt }: { endsAt: number | null | undefined }) {
  const { t } = useTranslation()
  const now = useNow()
  return (
    <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
      <Pause className="size-5 shrink-0 text-primary" aria-hidden />
      <div>
        <p role="status" className="font-semibold text-foreground">
          {t('clock.paused')}
        </p>
        <p className="text-sm text-muted-foreground">
          {t('clock.auto')} <span className="tabular-nums">{clock(secondsLeft(endsAt, now))}</span>
        </p>
      </div>
    </div>
  )
}
