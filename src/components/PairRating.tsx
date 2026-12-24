import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { PAIR_RATINGS, type PairRating as Rating } from '../types/game'

const ICONS: Record<Rating, string> = { easy: '🥱', good: '👌', hard: '🤯' }

type PairRatingProps = {
  ratings: Record<string, Rating>
  userId: string
  /** Missing for spectators. */
  onRate?: (rating: Rating) => void
}

export function PairRating({ ratings, userId, onRate }: PairRatingProps) {
  const { t } = useTranslation()
  const all = Object.values(ratings)
  return (
    <div role="group" aria-labelledby="pair-rating" className="space-y-2 pt-2">
      <p id="pair-rating" className="text-sm font-medium text-foreground">
        {t('pairRating.title')}
      </p>
      <div className="flex flex-wrap gap-2">
        {PAIR_RATINGS.map((rating) => {
          const count = all.filter((r) => r === rating).length
          return (
            <Button
              key={rating}
              type="button"
              variant={ratings[userId] === rating ? 'default' : 'outline'}
              aria-pressed={ratings[userId] === rating}
              disabled={!onRate}
              className="min-h-11"
              onClick={() => onRate?.(rating)}
            >
              <span aria-hidden>{ICONS[rating]}</span> {t(`pairRating.${rating}`)}
              {count > 0 ? <span className="tabular-nums"> · {count}</span> : null}
            </Button>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t('pairRating.note')}</p>
    </div>
  )
}
