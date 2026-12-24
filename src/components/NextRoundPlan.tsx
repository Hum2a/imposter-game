import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { WORD_PACK_OPTIONS } from '@/data/word-pack-options'
import { RULE_SWITCHES } from '@/lib/rules'
import { wordPackLabel } from '@/lib/word-pack-i18n'
import type { ClientMessage, GameState } from '@/types/game'

type NextRoundPlanProps = {
  gameState: GameState
  isHost: boolean
  send: (msg: ClientMessage) => void
}

/** What the next round will be, for the whole table. The host can swap the words here. */
export function NextRoundPlan({ gameState, isHost, send }: NextRoundPlanProps) {
  const { t } = useTranslation()
  // The wheel lends its rule to one round only.
  const s = gameState.ownSettings ?? gameState.gameSettings
  const pack = gameState.nextPackId ?? gameState.wordPackId
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t('plan.title')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm text-foreground">
        {isHost ? (
          <div className="space-y-1.5">
            <Label htmlFor="next-pack">{t('plan.words')}</Label>
            <select
              id="next-pack"
              value={pack}
              onChange={(e) => send({ type: 'SET_WORD_PACK', packId: e.target.value })}
              className="h-11 w-full max-w-sm rounded-md border border-input bg-background px-3 text-base text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {WORD_PACK_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {wordPackLabel(p.id, t)}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p role="status">
            {t('plan.words')}: <strong>{wordPackLabel(pack, t)}</strong>
          </p>
        )}
        <p>
          {t('plan.write', { seconds: s.writeSeconds })} · {t('plan.rounds', { count: s.maxClueRounds })} ·{' '}
          {t('plan.vote', { seconds: s.voteSeconds })}
        </p>
        <ul aria-label={t('plan.rules')} className="flex flex-wrap gap-2 empty:hidden">
          {RULE_SWITCHES.filter((key) => s[key]).map((key) => (
            <li key={key}>
              <Badge variant="outline">{t(`lobby.${key}Label`)}</Badge>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
