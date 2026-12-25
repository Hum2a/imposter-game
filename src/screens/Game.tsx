import { Fragment, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock } from 'lucide-react'

import { ConfirmModal } from '@/components/ConfirmModal'
import { GameScreen } from '../components/layout/GameScreen'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { categoryLabel } from '@/lib/category-label'
import { ClueMutatorRule } from '../components/ClueMutatorRule'
import { WheelRule } from '../components/WheelRule'
import { PeekCard } from '@/components/PeekCard'
import { cn } from '@/lib/utils'
import { clueWarning, draftSlot, readClueDraft, saveClueDraft } from '@/lib/clue-draft'
import { useNow } from '@/hooks/useSecondsLeft'
import { sanitizeClueDraft } from '@/lib/clue-input'
import type { ClientMessage, Player } from '../types/game'
import type { AuthUserProps } from './types'

type GameProps = AuthUserProps & {
  me: Player
  partyRoomId: string
  isHost: boolean
  send: (msg: ClientMessage) => void
  partyErrorCode?: string | null
  onDismissPartyError?: () => void
}

export default function Game({
  gameState,
  me,
  partyRoomId,
  isHost,
  send,
  partyErrorCode,
  onDismissPartyError,
}: GameProps) {
  const { t } = useTranslation()
  const now = useNow(gameState.pausedAt)
  const slot = draftSlot(partyRoomId, gameState)
  const [draft, setDraft] = useState(() => readClueDraft(slot))
  /** Why the last keystroke did not all make it in. */
  const [dropped, setDropped] = useState<'space' | 'letters' | null>(null)
  const [editing, setEditing] = useState(false)
  const [tabHidden, setTabHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  )
  const [endGameModalOpen, setEndGameModalOpen] = useState(false)


  useEffect(() => {
    const onVis = () => setTabHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const isSpectator = me.isSpectator === true
  const categoryOnly = gameState.gameSettings.categoryOnly
  const blind = categoryOnly && me.isImposter
  const word = blind
    ? categoryLabel(gameState.category, t) || t('game.noCategory')
    : me.isImposter
      ? gameState.imposterWord
      : gameState.word
  const ends = gameState.clueEndsAt
  const remaining =
    ends != null ? Math.max(0, Math.ceil((ends - now) / 1000)) : null
  const submitted = gameState.cluesSubmitted?.[me.id] === true
  const strictTurnOrder = gameState.gameSettings.strictTurnOrder === true
  const currentTurnId = strictTurnOrder ? (gameState.currentTurnId ?? null) : null
  const myTurn = !strictTurnOrder || currentTurnId === me.id
  const turnName = currentTurnId
    ? (gameState.players[currentTurnId]?.name ?? currentTurnId)
    : null
  const nextTurnId = strictTurnOrder
    ? (gameState.turnOrder ?? []).find(
        (id) =>
          id !== currentTurnId &&
          gameState.cluesSubmitted?.[id] !== true &&
          gameState.players[id] &&
          !gameState.players[id].isSpectator
      )
    : undefined
  const nextTurnName = nextTurnId
    ? (gameState.players[nextTurnId]?.name ?? nextTurnId)
    : null
  // In turn order the next player is already writing, so a sent clue stays sent.
  const locked = submitted && (strictTurnOrder || !editing)
  const emojiOnly = gameState.mutator?.kind === 'emoji'
  const strictClue = gameState.clueStrictWord === true && !emojiOnly
  const setClueDraft = (raw: string) => {
    const text = sanitizeClueDraft(raw, strictClue, emojiOnly)
    const unspaced = raw.replace(/\s/g, '')
    setDropped(
      strictClue && text !== unspaced.slice(0, 40) ? 'letters' : raw !== unspaced ? 'space' : null
    )
    setDraft(text)
    saveClueDraft(slot, text)
  }
  const warning = clueWarning(draft, blind ? '' : word, gameState.earlierClues ?? [])

  const submitClue = () => {
    if (locked || draft.trim().length < 1) return
    onDismissPartyError?.()
    send({ type: 'SUBMIT_CLUE', text: draft })
    setEditing(false)
  }

  const partyErr = (() => {
    switch (partyErrorCode) {
      case 'CLUE_PROFANITY':
        return t('game.clueProfanity')
      case 'INVALID_CLUE':
        return t('game.invalidClue')
      case 'CLUE_STRICT_REJECTED':
        return t('game.invalidClueStrict')
      case 'CLUE_MUTATOR_REJECTED':
        return t('mutator.rejected')
      case 'NOT_YOUR_TURN':
        return t('game.notYourTurn')
      case 'CALL_VOTE_NEEDS_CLUE':
        return t('game.callVoteNeedsClue')
      case 'CALL_VOTE_LIMIT':
        return t('game.callVoteLimit')
      default:
        return null
    }
  })()

  if (isSpectator) {
    return (
      <GameScreen className="text-center">
        <div className="flex flex-col items-center gap-2">
          <Badge variant="secondary">{t('game.clueWrite')}</Badge>
          <Badge variant="outline">{t('game.spectator')}</Badge>
        </div>
        <WheelRule id={gameState.wheelNow} />
        <ClueMutatorRule mutator={gameState.mutator} />
        <Card>
          <CardHeader>
            <CardTitle className="text-xl sm:text-2xl">{t('game.watchingTitle')}</CardTitle>
            <CardDescription className="text-base">{t('game.watchingClueDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            {strictTurnOrder && turnName ? (
              <p className="text-sm font-medium text-foreground" role="status">
                {t('game.waitingTurn', { name: turnName })}
                {nextTurnName ? ` · ${t('game.nextUp', { name: nextTurnName })}` : ''}
              </p>
            ) : null}
            {remaining != null ? (
              <p className="text-sm text-muted-foreground">
                {t('game.clueTimerOther')}{' '}
                <span className="font-mono font-medium tabular-nums">{remaining}s</span>.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">{t('game.timerSyncing')}</p>
            )}
          </CardContent>
        </Card>
      </GameScreen>
    )
  }

  return (
    <Fragment>
    <GameScreen className="text-center">
      <div className="flex flex-col items-center gap-2">
        <Badge variant="secondary">{t('game.clueWrite')}</Badge>
        <Badge variant="outline" className="tabular-nums">
          {t('game.clueCycle', {
            current: gameState.clueCycle,
            max: gameState.gameSettings.maxClueRounds,
          })}
        </Badge>
        {remaining != null ? (
          <Badge
            variant="outline"
            className="gap-1.5 font-mono text-sm tabular-nums"
            aria-live="polite"
            aria-atomic="true"
          >
            <Clock className="size-3.5" aria-hidden />
            {t('game.clueTimeLeft')} {remaining}s
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="gap-1.5 text-sm text-muted-foreground"
            aria-live="polite"
            aria-atomic="true"
          >
            <Clock className="size-3.5" aria-hidden />
            {t('game.timerSyncing')}
          </Badge>
        )}
      </div>

      {partyErr ? (
        <Alert variant="destructive" className="text-left">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{partyErr}</span>
            {onDismissPartyError ? (
              <Button type="button" variant="outline" size="sm" onClick={onDismissPartyError}>
                {t('lobby.dismiss')}
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card className="overflow-hidden border-primary/25 bg-gradient-to-b from-card to-primary/5 shadow-md motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:duration-300 motion-reduce:animate-none">
        <CardHeader>
          <CardTitle className="text-2xl sm:text-3xl">{t('peek.title')}</CardTitle>
          <CardDescription className="text-base">{t('peek.desc')}</CardDescription>
        </CardHeader>
        <CardContent className="pb-8">
          {/* A new clue round can change the word and the role, so deal a new card. */}
          <PeekCard key={gameState.clueCycle} faceClassName={me.isImposter ? 'border-stamp' : 'border-primary'}>
            <h3 className={cn('text-lg font-semibold', me.isImposter ? 'text-stamp' : 'text-primary')}>
              {blind
                ? t('game.yourCategory')
                : me.isImposter
                  ? t('game.yourWordImposter')
                  : t('game.yourWord')}
            </h3>
            <p className="font-display text-4xl leading-tight text-foreground [overflow-wrap:anywhere] sm:text-5xl">{word || '—'}</p>
            <p className="text-sm text-muted-foreground">
              {blind
                ? t('game.categoryClueBlurb')
                : me.isImposter
                  ? t('game.imposterClueBlurb')
                  : t('game.crewClueBlurb')}
            </p>
            {gameState.imposterCount === 2 ? (
              <p className="text-sm font-medium text-foreground">
                {blind
                  ? t('game.twoImpostersBlind')
                  : me.isImposter
                    ? t('game.twoImpostersImposter')
                    : t('game.twoImpostersCrew')}
              </p>
            ) : null}
            {me.role ? (
              <div className="w-full rounded-lg border border-border bg-background/70 p-3">
                <p className="font-semibold text-foreground">
                  {t('roles.youAre', { role: t(`roles.${me.role}`) })}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{t(`roles.${me.role}Rule`)}</p>
                {me.role === 'detective' && gameState.innocentId ? (
                  <p className="mt-2 font-medium text-foreground">
                    {t('roles.detectiveTip', {
                      name: gameState.players[gameState.innocentId]?.name ?? '',
                    })}
                  </p>
                ) : null}
              </div>
            ) : null}
          </PeekCard>
        </CardContent>
      </Card>

      {strictTurnOrder ? (
        <p className="text-sm font-medium text-foreground" role="status" aria-live="polite">
          {myTurn && !submitted
            ? t('game.yourTurn')
            : turnName
              ? t('game.waitingTurn', { name: turnName })
              : null}
          {nextTurnName ? ` · ${t('game.nextUp', { name: nextTurnName })}` : ''}
        </p>
      ) : null}

      <Card className="text-left">
        <CardHeader>
          <CardTitle className="text-lg">{t('game.submitClueTitle')}</CardTitle>
          <CardDescription>
            {t('game.submitClueDesc')}
            {strictClue ? (
              <span className="mt-1 block text-foreground/90">{t('game.clueStrictHint')}</span>
            ) : null}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <WheelRule id={gameState.wheelNow} />
          <ClueMutatorRule mutator={gameState.mutator} />
          {locked ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-medium text-primary" role="status">
                {t('game.clueSubmitted', { word: gameState.myClue ?? '…' })}
              </p>
              {strictTurnOrder ? null : (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => {
                    setClueDraft(gameState.myClue ?? '')
                    setEditing(true)
                  }}
                >
                  {t('game.changeClue')}
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="clue-input">{t('game.clueLabel')}</Label>
                <Input
                  id="clue-input"
                  value={draft}
                  onChange={(e) => setClueDraft(e.target.value)}
                  maxLength={40}
                  placeholder={emojiOnly ? '🍕' : t('game.cluePlaceholder')}
                  autoComplete="off"
                  disabled={!myTurn}
                  aria-label={t('game.clueLabel')}
                  aria-describedby="clue-feedback"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      submitClue()
                    }
                  }}
                />
                <p id="clue-feedback" role="status" className="min-h-5 text-sm text-foreground">
                  {warning
                    ? t(warning === 'word' ? 'game.warnWord' : 'game.warnRepeat')
                    : dropped
                      ? t(dropped === 'letters' ? 'game.droppedLetters' : 'game.droppedSpace')
                      : null}
                </p>
              </div>
              <Button
                type="button"
                className="min-h-11 w-full sm:self-center sm:max-w-xs"
                disabled={!myTurn || draft.trim().length < 1}
                onClick={submitClue}
              >
                {t('game.submitClue')}
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      {!isSpectator ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full sm:w-auto"
            disabled={!submitted}
            aria-describedby={submitted ? undefined : 'call-vote-hint'}
            onClick={() => send({ type: 'CALL_VOTE' })}
          >
            {t('game.callVote')}
          </Button>
          {!submitted ? (
            <p id="call-vote-hint" className="text-xs text-muted-foreground sm:self-center">
              {t('game.callVoteNeedsClue')}
            </p>
          ) : null}
          {isHost ? (
            <Button
              type="button"
              variant="destructive"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => setEndGameModalOpen(true)}
            >
              {t('game.endGame')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {tabHidden ? (
        <p className="text-center text-xs text-amber-700 dark:text-amber-400" role="status">
          {t('game.tabHidden')}
        </p>
      ) : null}
    </GameScreen>
    <ConfirmModal
      open={endGameModalOpen}
      onOpenChange={setEndGameModalOpen}
      title={t('game.endGameModalTitle')}
      description={t('game.endGameConfirm')}
      confirmLabel={t('game.endGame')}
      cancelLabel={t('common.cancel')}
      variant="destructive"
      onConfirm={() => send({ type: 'END_GAME' })}
    />
    </Fragment>
  )
}
