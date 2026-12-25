import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { announcement } from '@/lib/announce'
import type { GameState } from '@/types/game'

/** Long enough for a burst of clues to be read out as one count. */
const SETTLE_MS = 600

/** The one voice for screen readers: phases, counts and the vote. It stays put while the screens change. */
export function Announcer({ gameState, myId }: { gameState: GameState; myId: string }) {
  const { t } = useTranslation()
  const [said, setSaid] = useState('')
  const before = useRef<GameState | null>(null)
  const waiting = useRef<{ phase?: string; count?: string }>({})
  const timer = useRef(0)

  useEffect(() => {
    const news = announcement(before.current, gameState, myId)
    before.current = gameState
    if (!news) return
    const list = news.tally
      ?.map((x) => t('announce.tally', { name: x.name ?? t('voting.skipVote'), count: x.votes }))
      .join(', ')
    const text = t(news.key, { ...news.values, list })
    waiting.current = news.kind === 'phase' ? { phase: text } : { ...waiting.current, count: text }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const { phase, count } = waiting.current
      waiting.current = {}
      setSaid([phase, count].filter(Boolean).join(' '))
    }, SETTLE_MS)
  }, [gameState, myId, t])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <div role="status" aria-live="polite" data-announcer className="sr-only">
      {said}
    </div>
  )
}
