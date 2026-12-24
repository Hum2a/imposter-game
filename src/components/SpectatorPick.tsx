import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { ClientMessage, GameState } from '@/types/game'

const PHASES = ['clue_write', 'clue_reveal', 'discussion', 'voting', 'defence']

/** Something to do for people who joined mid-round: a private guess, checked at reveal. */
export function SpectatorPick({
  gameState,
  send,
}: {
  gameState: GameState
  send: (msg: ClientMessage) => void
}) {
  const { t } = useTranslation()
  if (!PHASES.includes(gameState.phase)) return null
  const players = Object.values(gameState.players).filter((p) => !p.isSpectator)
  const mine = gameState.players[gameState.myPrediction ?? '']
  return (
    <Card className="mx-auto mb-8 w-[calc(100%-2rem)] max-w-2xl">
      <CardHeader>
        <CardTitle id="prediction" className="text-lg">
          {t('predict.title')}
        </CardTitle>
        <CardDescription>{t('predict.desc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div role="group" aria-labelledby="prediction" className="flex flex-wrap gap-2">
          {players.map((p) => (
            <Button
              key={p.id}
              type="button"
              variant={mine?.id === p.id ? 'default' : 'outline'}
              aria-pressed={mine?.id === p.id}
              className="min-h-11 max-w-full"
              onClick={() => send({ type: 'PREDICT', targetId: p.id })}
            >
              <span className="truncate">{p.name}</span>
            </Button>
          ))}
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {mine ? t('predict.picked', { name: mine.name }) : t('predict.none')}
        </p>
      </CardContent>
    </Card>
  )
}

/** The spectators' table at reveal. */
export function SeerTable({ gameState, myId }: { gameState: GameState; myId: string }) {
  const { t } = useTranslation()
  const rows = Object.entries(gameState.seers ?? {}).sort(
    ([, a], [, b]) => b.right - a.right || a.total - b.total
  )
  if (rows.length === 0) return null
  const target = gameState.players[gameState.predictions?.[myId] ?? '']
  // Chaos and abandoned rounds are not scored.
  const scored = Object.keys(gameState.roundPoints ?? {}).length > 0
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t('predict.tableTitle')}</CardTitle>
        {target && scored ? (
          <CardDescription>
            {t(target.isImposter ? 'predict.right' : 'predict.wrong', { name: target.name })}
          </CardDescription>
        ) : null}
      </CardHeader>
      <CardContent>
        <ol className="space-y-2 text-sm">
          {rows.map(([id, r]) => (
            <li
              key={id}
              className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-2"
            >
              <span className="min-w-0 truncate font-medium text-foreground">{r.name}</span>
              <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">
                {t('predict.record', { right: r.right, total: r.total })}
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
