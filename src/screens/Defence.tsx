import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock } from 'lucide-react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Avatar } from '../components/Avatar'
import { GameScreen } from '../components/layout/GameScreen'
import { secondsLeft, useNow } from '../hooks/useSecondsLeft'
import { VOTE_SKIP_VALUE, type ClientMessage, type Player } from '../types/game'
import type { AuthUserProps } from './types'

type DefenceProps = AuthUserProps & {
  me: Player
  send: (msg: ClientMessage) => void
  partyErrorCode?: string | null
  onDismissPartyError?: () => void
}

/** The player leading the votes says their piece, and everyone may change their mind. */
export default function Defence({
  gameState,
  me,
  send,
  partyErrorCode,
  onDismissPartyError,
}: DefenceProps) {
  const { t } = useTranslation()
  const now = useNow(gameState.pausedAt)
  const [draft, setDraft] = useState('')
  const defendant = gameState.players[gameState.defendantId ?? '']
  const spoken = gameState.defenceText ?? null
  const mine = defendant?.id === me.id
  const error =
    partyErrorCode === 'DEFENCE_WORD' || partyErrorCode === 'DEFENCE_PROFANITY'
      ? t(`defence.error_${partyErrorCode}`)
      : null

  const defend = (text: string) => {
    onDismissPartyError?.()
    send({ type: 'DEFEND', text })
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (draft.trim()) defend(draft)
  }
  const choices = [
    ...Object.values(gameState.players)
      .filter((p) => !p.isSpectator && p.id !== me.id)
      .map((p) => ({ id: p.id, label: p.name })),
    { id: VOTE_SKIP_VALUE, label: t('voting.skipVote') },
  ]
  const choose = (id: string) =>
    send(
      id === VOTE_SKIP_VALUE
        ? { type: 'CAST_VOTE', skip: true }
        : { type: 'CAST_VOTE', targetId: id, wager: gameState.wagers?.[me.id] ?? 0 }
    )

  return (
    <GameScreen>
      <Card>
        <CardHeader className="text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <Badge variant="secondary">{t('defence.badge')}</Badge>
            <Badge variant="outline" className="gap-1.5 font-mono tabular-nums" role="timer">
              <Clock className="size-3.5" aria-hidden />
              {t('discussion.timeLeft')} {secondsLeft(gameState.talkEndsAt, now)}s
            </Badge>
          </div>
          <CardTitle className="text-2xl" role="status">
            {mine ? t('defence.titleYou') : t('defence.titleOther', { name: defendant?.name ?? '' })}
          </CardTitle>
          <CardDescription>{t(mine ? 'defence.descYou' : 'defence.descOther')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4">
          {defendant ? (
            <Avatar
              user={{ id: defendant.id, name: defendant.name, avatar: defendant.avatar }}
              size={72}
              className="border-2 border-destructive/40"
            />
          ) : null}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {mine && spoken === null ? (
            <form onSubmit={submit} className="w-full space-y-3">
              <Label htmlFor="defence">{t('defence.label')}</Label>
              <Input
                id="defence"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={80}
                autoComplete="off"
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" className="min-h-11" disabled={!draft.trim()}>
                  {t('defence.submit')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => defend('')}
                >
                  {t('defence.pass')}
                </Button>
              </div>
            </form>
          ) : (
            <p
              className="max-w-full text-center text-xl font-semibold text-foreground [overflow-wrap:anywhere]"
              aria-live="polite"
            >
              {spoken === null ? t('defence.waiting') : spoken ? `“${spoken}”` : t('defence.silent')}
            </p>
          )}
        </CardContent>
      </Card>

      {me.isSpectator ? null : (
        <Card>
          <CardHeader>
            <CardTitle id="rethink" className="text-lg">
              {t('defence.rethinkTitle')}
            </CardTitle>
            <CardDescription>{t('defence.rethinkDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <div role="radiogroup" aria-labelledby="rethink" className="flex flex-wrap gap-2">
              {choices.map((c) => (
                <Button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={me.votedFor === c.id}
                  variant={me.votedFor === c.id ? 'default' : 'outline'}
                  className="min-h-11 max-w-full"
                  onClick={() => choose(c.id)}
                >
                  <span className="truncate">{c.label}</span>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </GameScreen>
  )
}
