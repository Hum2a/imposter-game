import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Mic } from 'lucide-react'

import { ReactionBubble } from '@/components/ReactionBubble'
import { ReactionTray } from '@/components/ReactionTray'
import { TimerRing } from '@/components/TimerRing'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Avatar } from '../components/Avatar'
import { GameScreen } from '../components/layout/GameScreen'
import { useNow } from '../hooks/useSecondsLeft'
import { PHRASES_ABOUT, PHRASES_PLAIN, type ClientMessage, type Player } from '../types/game'
import type { AuthUserProps } from './types'

type DiscussionProps = AuthUserProps & { me: Player; send: (msg: ClientMessage) => void }

/** Must match `MAX_PHRASES_PER_PLAYER` in server/src/room.ts. */
const MAX_PHRASES = 6

/** Timed talk before a vote. Taking turns is a guide, not a lock, so nobody is ever muted. */
export default function Discussion({ gameState, me, send }: DiscussionProps) {
  const { t } = useTranslation()
  const now = useNow(gameState.pausedAt)
  const order = (gameState.speakingOrder ?? []).flatMap((id) => gameState.players[id] ?? [])
  const phrases = gameState.phrases ?? []
  const others = order.filter((p) => p.id !== me.id)
  const [about, setAbout] = useState('')
  const target = others.find((p) => p.id === about) ?? others[0]

  const total = gameState.gameSettings.discussionSeconds * 1000
  const elapsed = Math.max(0, total - ((gameState.talkEndsAt ?? now) - now))
  const turn = Math.min(order.length - 1, Math.floor((elapsed / total) * order.length))
  const speaker = order[turn]
  const canTalk = !me.isSpectator
  const outOfPhrases = phrases.filter((p) => p.playerId === me.id).length >= MAX_PHRASES

  return (
    <GameScreen>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{t('discussion.badge')}</Badge>
            <TimerRing label={t('discussion.timeLeft')} endsAt={gameState.talkEndsAt} pausedAt={gameState.pausedAt} total={gameState.gameSettings.discussionSeconds} />
          </div>
          <CardTitle className="text-2xl" role="status">
            {speaker?.id === me.id
              ? t('discussion.yourTurn')
              : t('discussion.turn', { name: speaker?.name ?? '' })}
          </CardTitle>
          <CardDescription>{t('discussion.desc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-2" aria-label={t('discussion.order')}>
            {order.map((p, i) => (
              <li
                key={p.id}
                aria-current={i === turn ? 'step' : undefined}
                className={`relative flex items-center gap-3 rounded-lg border px-3 py-2 ${
                  i === turn ? 'border-primary bg-primary/10' : 'border-border/80'
                }`}
              >
                <span className="w-4 text-sm tabular-nums text-muted-foreground">{i + 1}</span>
                <Avatar user={{ id: p.id, name: p.name, avatar: p.avatar }} size={36} glide />
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">{p.name}</span>
                <span className="truncate font-semibold text-primary">
                  {gameState.revealedClues[p.id] ||
                    t(p.muted ? 'table.hiddenClue' : 'clueReveal.noClue')}
                </span>
                {i === turn ? <Mic className="size-4 shrink-0 text-primary" aria-hidden /> : null}
                <ReactionBubble playerId={p.id} />
              </li>
            ))}
          </ol>
          <div className="pt-4">
            <ReactionTray players={gameState.players} canReact={canTalk} send={send} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('discussion.phrasesTitle')}</CardTitle>
          <CardDescription>{t('discussion.phrasesDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {canTalk ? (
            <>
              {target ? (
                <div className="space-y-1.5">
                  <Label htmlFor="phrase-about">{t('discussion.about')}</Label>
                  <select
                    id="phrase-about"
                    className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground sm:w-auto"
                    value={target.id}
                    onChange={(e) => setAbout(e.target.value)}
                  >
                    {others.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {[...(target ? PHRASES_ABOUT : []), ...PHRASES_PLAIN].map((phrase) => (
                  <Button
                    key={phrase}
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    disabled={outOfPhrases}
                    onClick={() =>
                      send(
                        (PHRASES_ABOUT as readonly string[]).includes(phrase)
                          ? { type: 'SAY', phrase, targetId: target!.id }
                          : { type: 'SAY', phrase }
                      )
                    }
                  >
                    {t(`discussion.say_${phrase}`, { name: target?.name })}
                  </Button>
                ))}
              </div>
              {outOfPhrases ? (
                <p className="text-xs text-muted-foreground">{t('discussion.outOfPhrases')}</p>
              ) : null}
            </>
          ) : null}
          <ul className="flex flex-col gap-1 text-sm" aria-live="polite">
            {phrases.map((p, i) => (
              <li key={i}>
                <span className="font-medium text-foreground">
                  {gameState.players[p.playerId]?.name}:
                </span>{' '}
                {t(`discussion.say_${p.phrase}`, {
                  name: gameState.players[p.targetId ?? '']?.name,
                })}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {canTalk ? (
        <Button
          type="button"
          className="min-h-11 w-full sm:w-auto sm:self-center"
          onClick={() => send({ type: 'CALL_VOTE' })}
        >
          {t('discussion.voteNow')}
        </Button>
      ) : null}
    </GameScreen>
  )
}
