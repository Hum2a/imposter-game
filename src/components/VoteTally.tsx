import { useInView } from 'motion/react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Avatar } from '@/components/Avatar'
import { ImposterIcon } from '@/components/icons'
import { Badge } from '@/components/ui/badge'
import { useStaggeredCount } from '@/hooks/useStaggeredCount'
import { cn } from '@/lib/utils'
import { VOTE_SKIP_VALUE, type GameState } from '@/types/game'
import { useStill } from '@/lib/comfort'
import { STAGGER } from '@/lib/motion'

/**
 * Who got the votes, once they are public, most accused first. Votes land one after another in every row at once,
 * so the highest is the last to stop. A tie then gets its own stamp. Screen readers hear the final numbers.
 */
export function VoteTally({ votes, players, tied = false }: Pick<GameState, 'votes' | 'players'> & { tied?: boolean }) {
  const { t } = useTranslation()
  const still = useStill()
  const byTarget = new Map<string, string[]>()
  for (const [voter, target] of Object.entries(votes)) {
    byTarget.set(target, [...(byTarget.get(target) ?? []), players[voter]?.name ?? voter])
  }
  const rows = [...byTarget].sort((a, b) => b[1].length - a[1].length)
  const total = Object.keys(votes).length
  const list = useRef<HTMLUListElement>(null)
  const seen = useInView(list, { once: true })
  const { count, done } = useStaggeredCount(seen ? (rows[0]?.[1].length ?? 0) : 0, STAGGER * 2000, still)
  const counted = done && (seen || still)

  if (total === 0) return <p className="text-sm text-muted-foreground">{t('reveal.noVotesList')}</p>

  return (
    <div className="flex flex-col gap-4">
    <ul ref={list} className="flex flex-col gap-4">
      {rows.map(([target, voters]) => {
        const shown = Math.min(count, voters.length)
        const skip = target === VOTE_SKIP_VALUE
        const player = players[target]
        return (
          <li key={target} className="flex items-center gap-3">
            {player && !skip ? (
              <Avatar user={{ id: player.id, name: player.name, avatar: player.avatar }} size={36} glide />
            ) : (
              <span aria-hidden className="size-9 shrink-0 rounded-full border-2 border-dashed border-muted-foreground/60" />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                  <span className="truncate">{skip ? t('voting.skipVote') : (player?.name ?? target)}</span>
                  {player?.isImposter && !skip ? (
                    <Badge variant="outline" className="shrink-0 gap-1">
                      <ImposterIcon />
                      {t('reveal.imposterStamp')}
                    </Badge>
                  ) : null}
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                  <span aria-hidden>{t('voting.tallyCount', { count: shown })}</span>
                  <span className="sr-only">{t('voting.tallyCount', { count: voters.length })}</span>
                </span>
              </div>
              <div aria-hidden className="h-3 overflow-hidden rounded-full bg-muted">
                <div
                  style={{ scale: `${shown / total} 1` }}
                  className={cn('h-full origin-left motion-safe:transition-[scale] motion-safe:duration-(--motion-card) motion-safe:ease-out', skip ? 'bg-muted-foreground' : player?.isImposter ? 'hatched bg-stamp' : 'bg-primary')}
                />
              </div>
              <p className="text-sm text-muted-foreground">{t('voting.tallyFrom', { names: voters.join(', ') })}</p>
            </div>
          </li>
        )
      })}
    </ul>
    {tied ? (
      <p className={cn('text-center', !counted && 'invisible')}>
        <span key={String(counted)} className={cn('stamp text-lg', counted && 'motion-safe:animate-stamp')}>{t('voting.tied')}</span>
      </p>
    ) : null}
    </div>
  )
}
