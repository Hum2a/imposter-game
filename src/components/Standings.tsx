import { useTranslation } from 'react-i18next'
import { Trophy } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { RoundPoints, Standing } from '../types/game'

const PARTS = ['win', 'vote', 'guess', 'wager'] as const
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

type StandingsProps = {
  title: string
  rows: Standing[]
  /** Points that win the match; 0 or missing shows no target. */
  target?: number
  roundPoints?: Record<string, RoundPoints>
  winners?: Standing[]
}

/** Match table, with a podium once somebody has won. Players on equal points share a place. */
export function Standings({ title, rows, target = 0, roundPoints, winners = [] }: StandingsProps) {
  const { t } = useTranslation()
  const table = [...rows].sort((a, b) => b.points - a.points)
  const place = (points: number) => 1 + table.filter((r) => r.points > points).length
  const podium = winners.length > 0 ? table.filter((r) => r.points > 0 && place(r.points) <= 3) : []
  return (
    <Card className={winners.length > 0 ? 'border-primary/60' : undefined}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          {winners.length > 0 ? <Trophy className="size-5 text-primary" aria-hidden /> : null}
          {winners.length > 0
            ? t(winners.length > 1 ? 'match.winners' : 'match.winner', {
                name: winners.map((w) => w.name).join(' & '),
              })
            : title}
        </CardTitle>
        {target > 0 ? (
          <CardDescription>
            {t(winners.length > 0 ? 'match.over' : 'match.firstTo', { target })}
          </CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {podium.length > 0 ? (
          <ul aria-label={t('match.podium')} className="flex items-end justify-center gap-2">
            {podium.map((r) => (
              <li
                key={r.id}
                className={`flex min-w-0 max-w-36 flex-1 flex-col items-center rounded-t-xl border border-b-4 border-primary/40 bg-primary/10 px-3 pb-2 ${
                  { 1: 'pt-8', 2: 'pt-5' }[place(r.points)] ?? 'pt-2'
                }`}
              >
                <span aria-hidden className="text-2xl">
                  {['🥇', '🥈', '🥉'][place(r.points) - 1]}
                </span>
                <span className="max-w-full truncate font-semibold text-foreground">{r.name}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <ol className="space-y-2 text-sm">
          {table.map((r) => {
            const round = roundPoints?.[r.id]
            return (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 px-3 py-2"
              >
                <span className="w-5 tabular-nums text-muted-foreground">{place(r.points)}</span>
                <span className="font-medium text-foreground">{r.name}</span>
                {PARTS.map((part) =>
                  round?.[part] ? (
                    <Badge key={part} variant="outline" className="tabular-nums">
                      {t(`match.${part}`)} {signed(round[part])}
                    </Badge>
                  ) : null
                )}
                <span className="ml-auto font-semibold tabular-nums text-foreground">
                  {t('match.points', { count: r.points })}
                </span>
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}
