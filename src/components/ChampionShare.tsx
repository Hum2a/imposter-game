import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { championImage, championText, type ChampionCard } from '../lib/champion-card'
import { isDiscordActivity } from '../lib/discord-context'
import type { Standing } from '../types/game'

type ChampionShareProps = { winners: Standing[]; rows: Standing[]; seriesRounds: number }

/** Copy the result, or save it as a picture. Discord blocks downloads, so it only gets the copy. */
export function ChampionShare({ winners, rows, seriesRounds }: ChampionShareProps) {
  const { t } = useTranslation()
  const [note, setNote] = useState('')
  const name = winners.map((w) => w.name).join(' & ')
  const many = winners.length > 1
  const card: ChampionCard = {
    heading:
      seriesRounds > 0
        ? t(many ? 'match.champions' : 'match.champion', { name })
        : t(many ? 'match.winners' : 'match.winner', { name }),
    rows: rows
      .slice(0, 3)
      .map((r) => ({ name: r.name, points: t('match.points', { count: r.points }) })),
    url: 'imposter-game.site',
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(championText(card))
      setNote(t('match.copied'))
    } catch {
      window.prompt(t('daily.copyPrompt'), championText(card))
    }
  }

  const savePicture = async () => {
    const blob = await championImage(card)
    if (!blob) return setNote(t('match.pictureFailed'))
    const file = new File([blob], 'imposter-champion.png', { type: 'image/png' })
    // Phones get their share sheet; everything else a download.
    if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    const href = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = href
    link.download = file.name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(href), 10_000)
    setNote(t('match.pictureSaved'))
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isDiscordActivity() ? null : (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => void savePicture()}
        >
          {t('match.savePicture')}
        </Button>
      )}
      <Button type="button" variant="outline" className="min-h-11" onClick={() => void copy()}>
        {t('match.copyResult')}
      </Button>
      <span role="status" className="text-sm text-muted-foreground">
        {note}
      </span>
    </div>
  )
}
