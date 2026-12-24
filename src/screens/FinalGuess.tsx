import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Avatar } from '../components/Avatar'
import { GameScreen } from '../components/layout/GameScreen'
import type { ClientMessage, Player } from '../types/game'
import type { AuthUserProps } from './types'

type FinalGuessProps = AuthUserProps & {
  me: Player
  send: (msg: ClientMessage) => void
}

/** The caught imposter gets one guess at the crew word; everyone else sweats. */
export default function FinalGuess({ gameState, me, send }: FinalGuessProps) {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  const [draft, setDraft] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [])

  const guessing = me.id === gameState.accusedId
  const accused = gameState.players[gameState.accusedId ?? '']
  const remaining =
    gameState.guessEndsAt != null
      ? Math.max(0, Math.ceil((gameState.guessEndsAt - now) / 1000))
      : null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text || sent) return
    setSent(true)
    send({ type: 'SUBMIT_GUESS', text })
  }

  return (
    <GameScreen>
      <Card>
        <CardHeader className="text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <Badge variant="secondary">{t('finalGuess.badge')}</Badge>
            {remaining != null ? (
              <Badge variant="outline" className="gap-1.5 font-mono tabular-nums" role="timer">
                <Clock className="size-3.5" aria-hidden />
                {t('finalGuess.timeLeft')} {remaining}s
              </Badge>
            ) : null}
          </div>
          <CardTitle className="text-2xl" role="status">
            {guessing
              ? t('finalGuess.titleYou')
              : t('finalGuess.titleOther', { name: accused?.name ?? '' })}
          </CardTitle>
          <CardDescription>
            {guessing ? t('finalGuess.descYou') : t('finalGuess.descOther')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {guessing ? (
            <form onSubmit={submit} className="space-y-3">
              <Label htmlFor="final-guess">{t('finalGuess.label')}</Label>
              <Input
                id="final-guess"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={40}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={sent}
              />
              <Button type="submit" className="min-h-11 w-full" disabled={sent || !draft.trim()}>
                {t('finalGuess.submit')}
              </Button>
              {sent ? (
                <p className="text-sm text-muted-foreground" role="status">
                  {t('finalGuess.sent')}
                </p>
              ) : null}
            </form>
          ) : (
            <div className="flex flex-col items-center gap-3 py-4">
              {accused ? (
                <Avatar
                  user={{ id: accused.id, name: accused.name, avatar: accused.avatar }}
                  size={80}
                  className="border-2 border-destructive/40"
                />
              ) : null}
              {gameState.word ? (
                <p className="text-sm text-muted-foreground">
                  {t('finalGuess.yourWord', { word: gameState.word })}
                </p>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>
    </GameScreen>
  )
}
