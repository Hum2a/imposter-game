import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { VenetianMask } from 'lucide-react'

import { Avatar } from '@/components/Avatar'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { VOTE_SKIP_VALUE, type GameState } from '@/types/game'
import { useStill } from '@/lib/comfort'

/** Who got the votes, once they are public. Bars grow a row at a time, most accused first. */
export function VoteTally({ votes, players }: Pick<GameState, 'votes' | 'players'>) {
  const { t } = useTranslation()
  const still = useStill()
  const byTarget = new Map<string, string[]>()
  for (const [voter, target] of Object.entries(votes)) {
    byTarget.set(target, [...(byTarget.get(target) ?? []), players[voter]?.name ?? voter])
  }
  const rows = [...byTarget].sort((a, b) => b[1].length - a[1].length)
  const total = Object.keys(votes).length

  if (total === 0) return <p className="text-sm text-muted-foreground">{t('reveal.noVotesList')}</p>

  return (
    <ul className="flex flex-col gap-4">
      {rows.map(([target, voters], i) => {
        const skip = target === VOTE_SKIP_VALUE
        const player = players[target]
        return (
          <li key={target} className="flex items-center gap-3">
            {player && !skip ? (
              <Avatar user={{ id: player.id, name: player.name, avatar: player.avatar }} size={36} />
            ) : (
              <span aria-hidden className="size-9 shrink-0 rounded-full border-2 border-dashed border-muted-foreground/60" />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                  <span className="truncate">{skip ? t('voting.skipVote') : (player?.name ?? target)}</span>
                  {player?.isImposter && !skip ? (
                    <Badge variant="outline" className="shrink-0 gap-1">
                      <VenetianMask aria-hidden />
                      {t('reveal.imposterStamp')}
                    </Badge>
                  ) : null}
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                  {t('voting.tallyCount', { count: voters.length })}
                </span>
              </div>
              <div aria-hidden className="h-3 overflow-hidden rounded-full bg-muted">
                <motion.div
                  initial={still ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.45, delay: 0.15 + i * 0.18, ease: 'easeOut' }}
                  style={{ width: `${(voters.length / total) * 100}%` }}
                  className={cn('h-full origin-left rounded-full', skip ? 'bg-muted-foreground' : player?.isImposter ? 'hatched bg-stamp' : 'bg-primary')}
                />
              </div>
              <p className="text-sm text-muted-foreground">{t('voting.tallyFrom', { names: voters.join(', ') })}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
