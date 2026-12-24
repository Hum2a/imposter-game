import { useTranslation } from 'react-i18next'
import { Trophy } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { compareStandings } from '../lib/champion-card'
import type { RoundPoints, Standing } from '../types/game'
import { ChampionShare } from './ChampionShare'

const PARTS = ['win', 'vote', 'guess', 'wager'] as const
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

type StandingsProps = {
  title: string
  rows: Standing[]
  /** Points that win the match; 0 or missing shows no target. */
  target?: number
  /** Rounds in the series; 0 or missing is no series. */
  seriesRounds?: number
  roundsScored?: number
  roundPoints?: Record<string, RoundPoints>
  winners?: Standing[]
}

/** Match table, with a podium once somebody has won. Players level on points and tie-breaks share a place. */
export function Standings({ title, rows, target = 0, seriesRounds = 0, roundsScored = 0, roundPoints, winners = [] }: StandingsProps) {
  const { t } = useTranslation()
  const table = [...rows].sort(compareStandings)
  const place = (row: Standing) => 1 + table.filter((r) => compareStandings(r, row) < 0).length
  const podium = winners.length > 0 ? table.filter((r) => r.points > 0 && place(r) <= 3) : []
  return (
    <Card className={winners.length > 0 ? 'border-primary/60' : undefined}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          {winners.length > 0 ? <Trophy className="size-5 text-primary" aria-hidden /> : null}
          {winners.length > 0
            ? t(
                {
                  match: ['match.winner', 'match.winners'],
                  series: ['match.champion', 'match.champions'],
                }[seriesRounds > 0 ? 'series' : 'match'][winners.length > 1 ? 1 : 0]!,
                {
                  name: winners.map((w) => w.name).join(' & '),
                }
              )
            : title}
        </CardTitle>
        {target > 0 ? (
          <CardDescription>
            {t(winners.length > 0 ? 'match.over' : 'match.firstTo', { target })}
          </CardDescription>
        ) : null}
        {seriesRounds > 0 ? (
          <CardDescription>
            {t(winners.length > 0 ? 'match.seriesOver' : 'match.seriesRound', {
              round: roundsScored,
              rounds: seriesRounds,
            })}{' '}
            {t('match.tieBreaks')}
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
                  { 1: 'pt-8', 2: 'pt-5' }[place(r)] ?? 'pt-2'
                }`}
              >
                <span aria-hidden className="text-2xl">
                  {['🥇', '🥈', '🥉'][place(r) - 1]}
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
                <span className="w-5 tabular-nums text-muted-foreground">{place(r)}</span>
                <span className="font-medium text-foreground">{r.name}</span>
                {PARTS.map((part) =>
                  round?.[part] ? (
                    <Badge key={part} variant="outline" className="tabular-nums">
                      {t(`match.${part}`)} {signed(round[part])}
                    </Badge>
                  ) : null
                )}
                {seriesRounds > 0 ? (
                  <span className="text-xs text-muted-foreground">
                    {t('match.tally', { wins: r.wins ?? 0, votes: r.votes ?? 0 })}
                  </span>
                ) : null}
                <span className="ml-auto font-semibold tabular-nums text-foreground">
                  {t('match.points', { count: r.points })}
                </span>
              </li>
            )
          })}
        </ol>
        {winners.length > 0 ? (
          <ChampionShare winners={winners} rows={table} seriesRounds={seriesRounds} />
        ) : null}
      </CardContent>
    </Card>
  )
}
