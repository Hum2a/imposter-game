import { MessageCircleOff, SmilePlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { COOLDOWN_MS, EMOJI, muteReactions, REACTIONS, useReactions, useReactionsMuted, type Reaction } from '@/lib/reactions'
import type { ClientMessage, Player } from '@/types/game'

type ReactionTrayProps = {
  players: Record<string, Player>
  /** False for people who can only watch the reactions. */
  canReact: boolean
  send: (msg: ClientMessage) => void
}

/** Quick reactions for tables without voice, and this player's switch to hide them all. */
export function ReactionTray({ players, canReact, send }: ReactionTrayProps) {
  const { t } = useTranslation()
  const muted = useReactionsMuted()
  const last = useReactions().at(-1)
  const [resting, setResting] = useState(false)

  useEffect(() => {
    if (!resting) return
    const timer = setTimeout(() => setResting(false), COOLDOWN_MS)
    return () => clearTimeout(timer)
  }, [resting])

  const react = (reaction: Reaction) => {
    // Not `disabled`: that would throw away keyboard focus after every press.
    if (resting) return
    setResting(true)
    send({ type: 'REACT', reaction })
  }

  return (
    <div role="group" aria-label={t('reactions.title')} className="flex flex-wrap items-center justify-center gap-1.5">
      {muted || !canReact
        ? null
        : REACTIONS.map((reaction) => (
            <Button
              key={reaction}
              type="button"
              variant="outline"
              className="min-h-11 min-w-11 px-3 aria-disabled:opacity-50"
              aria-disabled={resting}
              aria-label={t(`reactions.${reaction}`)}
              onClick={() => react(reaction)}
            >
              {reaction in EMOJI ? (
                <span aria-hidden className="text-xl leading-none">
                  {EMOJI[reaction as keyof typeof EMOJI]}
                </span>
              ) : (
                t(`reactions.${reaction}`)
              )}
            </Button>
          ))}
      <Button type="button" variant="ghost" className="min-h-11" onClick={() => muteReactions(!muted)}>
        {muted ? <SmilePlus aria-hidden /> : <MessageCircleOff aria-hidden />}
        {t(muted ? 'reactions.unmute' : 'reactions.mute')}
      </Button>
      <span aria-live="polite" className="sr-only">
        {last && players[last.playerId]
          ? t('reactions.said', { name: players[last.playerId]!.name, reaction: t(`reactions.${last.reaction}`) })
          : ''}
      </span>
    </div>
  )
}
