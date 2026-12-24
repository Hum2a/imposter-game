import { useTranslation } from 'react-i18next'
import { LogOut, Wifi, WifiOff } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { secondsLeft, useNow } from '@/hooks/useSecondsLeft'
import type { GameState, Player } from '@/types/game'

/** For player cards: here, or reconnecting. Icon and words, never colour alone. */
export function ConnectionBadge({ player, pausedAt }: { player: Player; pausedAt?: number | null }) {
  const { t } = useTranslation()
  if (player.isBot) return null
  if (!player.awayUntil) {
    return (
      <span className="shrink-0 text-muted-foreground" title={t('connection.here')}>
        <Wifi className="size-4" aria-hidden />
        <span className="sr-only">{t('connection.here')}</span>
      </span>
    )
  }
  return (
    <Badge variant="outline" className="shrink-0 gap-1">
      <WifiOff className="size-3.5" aria-hidden />
      {t('connection.away')}
      <Countdown until={player.awayUntil} pausedAt={pausedAt} />
    </Badge>
  )
}

/** Hidden from screen readers, which would read out every tick. */
function Countdown({ until, pausedAt }: { until: number; pausedAt?: number | null }) {
  const now = useNow()
  // Seats are held during a pause; the full countdown starts afterwards.
  if (pausedAt != null) return null
  return (
    <span aria-hidden className="tabular-nums">
      {secondsLeft(until, now)}s
    </span>
  )
}

/** Who has dropped out or is trying to get back, in every phase. */
export function ConnectionNotices({ gameState, myId }: { gameState: GameState; myId: string }) {
  const { t } = useTranslation()
  const away = Object.values(gameState.players).filter((p) => p.awayUntil && p.id !== myId)
  const gone = gameState.gone ?? []
  return (
    <ul
      role="status"
      className="mx-auto flex w-[calc(100%-2rem)] max-w-2xl flex-col items-center gap-1 text-sm text-foreground [&>li]:mt-2"
    >
      {away.map((p) => (
        <li key={p.id} className="flex max-w-full items-center gap-2">
          <WifiOff className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {t('connection.awayNotice', { name: p.name })}
          </span>
          <Countdown until={p.awayUntil!} pausedAt={gameState.pausedAt} />
        </li>
      ))}
      {gone.map((p) => (
        <li key={p.id} className="flex max-w-full items-center gap-2 text-muted-foreground">
          <LogOut className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {t('connection.goneNotice', { name: p.name })}
          </span>
        </li>
      ))}
    </ul>
  )
}
