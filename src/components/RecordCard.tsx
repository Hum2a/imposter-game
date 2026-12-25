import {
  BookOpen,
  Crown,
  Drama,
  Eye,
  Flame,
  Footprints,
  Frame,
  HatGlasses,
  KeyRound,
  Lock,
  Medal,
  Scale,
  Search,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Skeleton } from '@/components/ui/skeleton'
import { badgeProgress, rate, summarise, type BadgeId, type RoundFact } from '@/lib/player-record'
import { cn } from '@/lib/utils'

const ICONS: Record<BadgeId, LucideIcon> = {
  first_round: Footprints,
  first_catch: Search,
  first_lie: Drama,
  both_sides: Scale,
  word_thief: KeyRound,
  framed: Frame,
  hawk_eye: Eye,
  detective: Medal,
  perfect_liar: HatGlasses,
  hot_streak: Flame,
  untouchable: ShieldCheck,
  full_house: Users,
  good_host: Crown,
  well_read: BookOpen,
  regular: Medal,
}

/** A poker chip with a picture on it. */
export function BadgeChip({ id, earned }: { id: BadgeId; earned: boolean }) {
  const Icon = earned ? ICONS[id] : Lock
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-12 shrink-0 place-items-center rounded-full border-4 border-dashed',
        earned
          ? 'border-felt-ink bg-felt text-felt-ink shadow-[0_3px_0_var(--felt-dark)]'
          : 'border-border bg-muted text-muted-foreground'
      )}
    >
      <Icon className="size-5" />
    </span>
  )
}

/** The same boxes as `RecordCard`, empty. */
export function RecordSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <Skeleton key={n} className="h-[5.6rem] rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-6 w-32" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-x-4 gap-y-3">
        {Object.keys(ICONS).map((id) => (
          <div key={id} className="flex items-center gap-3">
            <Skeleton className="size-12 shrink-0 rounded-full" />
            <Skeleton className="h-9 flex-1" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Win rates, streaks and badges, all worked out from the rounds. */
export function RecordCard({ rounds }: { rounds: readonly RoundFact[] }) {
  const { t } = useTranslation()
  const record = summarise(rounds)
  const badges = badgeProgress(rounds)
  const percent = (part: number, whole: number) => {
    const r = rate(part, whole)
    return r === null ? '–' : `${r}%`
  }
  const tiles = [
    { id: 'rounds', value: String(record.rounds), note: '' },
    { id: 'crew', value: percent(record.crew.won, record.crew.played), note: t('record.of', record.crew) },
    { id: 'imposter', value: percent(record.imposter.won, record.imposter.played), note: t('record.of', record.imposter) },
    { id: 'votes', value: percent(record.votes.right, record.votes.cast), note: t('record.of', { won: record.votes.right, played: record.votes.cast }) },
    { id: 'streak', value: String(record.streak.now), note: t('record.best', { count: record.streak.best }) },
  ]

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
        {tiles.map(({ id, value, note }) => (
          <div key={id} className="flex flex-col-reverse justify-end rounded-lg bg-muted px-4 py-3">
            <dt className="text-sm text-foreground">{t(`record.${id}`)}</dt>
            <dd className="font-display text-3xl tabular-nums text-foreground">
              {value}
              {note ? <span className="block pb-1 font-sans text-sm text-muted-foreground">{note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      <section className="flex flex-col gap-3">
        <h3 className="flex items-baseline justify-between gap-2 text-base font-semibold text-foreground">
          {t('badges.title')}
          <span className="text-sm font-normal text-muted-foreground">
            {t('badges.count', { done: badges.filter((b) => b.earned).length, all: badges.length })}
          </span>
        </h3>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-x-4 gap-y-3">
          {badges.map(({ id, done, goal, earned }) => (
            <li key={id} className="flex items-center gap-3">
              <BadgeChip id={id} earned={earned} />
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-foreground">
                  {t(`badges.${id}`)}
                  {earned ? <span className="sr-only"> · {t('badges.earned')}</span> : null}
                </p>
                <p className="text-muted-foreground">
                  {t(`badges.${id}_how`)}
                  {!earned && goal > 1 ? ` (${done}/${goal})` : ''}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
