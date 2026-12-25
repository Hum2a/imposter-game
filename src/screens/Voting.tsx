import { Fragment, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, CircleDot } from 'lucide-react'

import { ConfirmModal } from '@/components/ConfirmModal'
import { ConnectionBadge } from '../components/Connection'
import { Avatar } from '../components/Avatar'
import { GameScreen } from '../components/layout/GameScreen'
import { useNow } from '@/hooks/useSecondsLeft'
import { TimerRing } from '@/components/TimerRing'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { Separator } from '@/components/ui/separator'
import type { ClientMessage, Player } from '../types/game'
import { VOTE_SKIP_VALUE } from '../types/game'
import type { AuthUserProps } from './types'
import { cue } from '../sfx/engine'
import { trackEvent } from '../lib/analytics'

type VotingProps = AuthUserProps & {
  me: Player
  isHost: boolean
  send: (msg: ClientMessage) => void
}

type Selection = 'skip' | string

/** Lands on the vote the server holds. */
/** Says which one is picked without relying on its red or dark outline. */
function PickedTick({ className }: { className: string }) {
  return (
    <span aria-hidden className={cn('absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full', className)}>
      <Check className="size-4" />
    </span>
  )
}

function VoteStamp({ className }: { className: string }) {
  const { t } = useTranslation()
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <span className={cn('stamp text-base motion-safe:animate-stamp', className)}>
        {t('voting.yourVoteMark')}
      </span>
    </span>
  )
}

export default function Voting({ gameState, me, isHost, send }: VotingProps) {
  const { t } = useTranslation()
  const myVote: Selection | null = !me.hasVoted
    ? null
    : me.votedFor === VOTE_SKIP_VALUE
      ? 'skip'
      : me.votedFor
  const [picked, setSelected] = useState<Selection | null>(null)
  const selected = picked ?? myVote
  const [endGameModalOpen, setEndGameModalOpen] = useState(false)
  const myWager = gameState.wagers?.[me.id] ?? 0
  const [wager, setWager] = useState(myWager)
  const players = Object.values(gameState.players)
  const balance = gameState.scores?.[me.id] ?? 0
  const maxWager = gameState.gameSettings.wagers ? Math.min(3, balance) : 0

  const isSpectator = me.isSpectator === true
  const votingPlayers = players.filter((p) => !p.isSpectator)
  const votedCount = votingPlayers.filter((p) => p.hasVoted).length
  // Nothing new to send: the vote on the server is the one on screen.
  const upToDate =
    myVote !== null && selected === myVote && (selected === 'skip' || Math.min(wager, maxWager) === myWager)
  const nameOf = (choice: Selection) => gameState.players[choice]?.name ?? ''
  const voteEnds = gameState.voteEndsAt
  const now = useNow(gameState.pausedAt)
  const expired = voteEnds != null && now >= voteEnds

  // One tab stop for the whole ballot; arrow keys move between names, then skip.
  const ballot = useRef<HTMLDivElement>(null)
  const choices: Selection[] = [...votingPlayers.filter((p) => p.id !== me.id).map((p) => p.id), 'skip']
  const tabStop = selected !== null && choices.includes(selected) ? selected : choices[0]
  const onArrow = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const from = choices.indexOf((document.activeElement as HTMLElement | null)?.dataset.choice ?? '')
    const next = choices[(from + step + choices.length) % choices.length]!
    setSelected(next)
    for (const el of ballot.current?.querySelectorAll<HTMLElement>('[data-choice]') ?? []) {
      if (el.dataset.choice === next) el.focus()
    }
  }

  const confirm = () => {
    if (!selected || upToDate || isSpectator) return
    trackEvent('VoteSubmit')
    cue('vote')
    if (selected === 'skip') {
      send({ type: 'CAST_VOTE', skip: true })
    } else {
      send({ type: 'CAST_VOTE', targetId: selected, wager: Math.min(wager, maxWager) })
    }
  }

  const voteLine = (p: Player) => {
    if (!p.hasVoted) return t('voting.thinking')
    if (p.votedFor === VOTE_SKIP_VALUE) return t('voting.skipped')
    return t('voting.voted')
  }

  if (isSpectator) {
    return (
      <GameScreen>
        <Card className="transition-shadow duration-200 motion-reduce:transition-none">
          <CardHeader className="text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <Badge variant="secondary">{t('voting.voting')}</Badge>
              <Badge variant="outline">{t('voting.spectator')}</Badge>
              <TimerRing label={t('voting.timeLeft')} endsAt={voteEnds} pausedAt={gameState.pausedAt} total={gameState.gameSettings.voteSeconds} />
            </div>
            <CardTitle className="text-2xl">{t('voting.watchingTitle')}</CardTitle>
            <CardDescription>{t('voting.watchingDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
              {votingPlayers.map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <Avatar user={{ id: p.id, name: p.name, avatar: p.avatar }} size={36} glide />
                  <span className="font-medium text-foreground">{p.name}</span>
                  <span>{voteLine(p)}</span>
                <ConnectionBadge player={p} pausedAt={gameState.pausedAt} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </GameScreen>
    )
  }

  return (
    <Fragment>
    <GameScreen>
      <Card className="transition-shadow duration-200 motion-reduce:transition-none">
        <CardHeader className="text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <Badge variant="secondary">{t('voting.voting')}</Badge>
            <Badge variant="outline" className="tabular-nums">
              {t('voting.countVoted', { count: votedCount, total: votingPlayers.length })}
            </Badge>
            <TimerRing
              label={t('voting.timeLeft')}
              endsAt={voteEnds}
              pausedAt={gameState.pausedAt}
              total={gameState.gameSettings.voteSeconds}
              mine={myVote === null}
            />
          </div>
          <CardTitle id="voting-heading" className="text-2xl">
              {t(gameState.imposterCount === 2 ? 'voting.whoImposterTwo' : 'voting.whoImposter')}
          </CardTitle>
          <CardDescription>
            {t('voting.instructionsV2')}
            {expired && !me.hasVoted ? ` ${t('voting.timeExpired')}` : ''}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div
            ref={ballot}
            className="flex min-w-0 flex-col gap-4"
            role="radiogroup"
            aria-labelledby="voting-heading"
            onKeyDown={onArrow}
          >
            <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {votingPlayers.map((p) => {
                const isSelf = p.id === me.id
                const isSelected = selected === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={isSelf}
                    role="radio"
                    data-choice={p.id}
                    tabIndex={tabStop === p.id ? 0 : -1}
                    aria-checked={isSelected}
                    aria-label={
                      isSelf
                        ? t('voting.cannotVoteSelf', { name: p.name })
                        : t('voting.selectToVote', { name: p.name })
                    }
                    className={cn('poster', isSelected && 'poster-picked')}
                    onClick={() => setSelected(p.id)}
                  >
                    {isSelected ? <PickedTick className="bg-[oklch(0.5_0.2_27)] text-[oklch(0.95_0.03_90)]" /> : null}
                    <span aria-hidden className="font-display text-xl tracking-wide sm:text-2xl">
                      {t(isSelf ? 'voting.you' : 'voting.wanted')}
                    </span>
                    {/* A hop when their own vote is in. */}
                    <span key={String(p.hasVoted)} className={p.hasVoted ? 'hop' : undefined}>
                      <Avatar user={{ id: p.id, name: p.name, avatar: p.avatar }} size={64} glide />
                    </span>
                    <span className="max-w-full truncate font-semibold">{p.name}</span>
                    <span className="max-w-full font-mono text-xs [overflow-wrap:anywhere]">
                      {gameState.revealedClues[p.id]
                        ? `“${gameState.revealedClues[p.id]}”`
                        : t(p.muted ? 'table.hiddenClue' : 'clueReveal.noClue')}
                    </span>
                    {myVote === p.id ? <VoteStamp className="bg-[oklch(0.95_0.03_90)]" /> : null}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              role="radio"
              data-choice="skip"
              tabIndex={tabStop === 'skip' ? 0 : -1}
              aria-checked={selected === 'skip'}
              aria-label={t('voting.skipAria')}
              className={cn(
                'relative flex min-h-16 w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border-2 border-dashed px-4 py-3 text-foreground outline-none transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring motion-reduce:transition-none',
                selected === 'skip' ? 'border-foreground bg-accent' : 'border-muted-foreground/60 hover:border-foreground'
              )}
              onClick={() => setSelected('skip')}
            >
              {selected === 'skip' ? <PickedTick className="bg-foreground text-background" /> : null}
              <span className="font-semibold">{t('voting.skipVote')}</span>
              <span className="text-sm text-muted-foreground">{t('voting.skipHint')}</span>
              {myVote === 'skip' ? <VoteStamp className="bg-card" /> : null}
            </button>
          </div>
        </CardContent>
        <Separator />
        <CardFooter className="flex-col gap-4 pt-6">
          <p role="status" className="w-full text-center text-sm font-medium text-foreground sm:text-left">
            {myVote === null
              ? t('voting.notVoted')
              : myVote === 'skip'
                ? t('voting.yourVoteSkip')
                : t('voting.yourVote', { name: nameOf(myVote) })}
          </p>
          {gameState.gameSettings.wagers ? (
            <div className="flex w-full flex-col gap-3 text-center sm:text-left">
              <p id="wager-label" className="text-sm font-semibold text-foreground">
                {t('wager.title', { balance })}
              </p>
              <p className="text-xs text-muted-foreground">
                {t(maxWager > 0 ? (me.isImposter ? 'wager.helpImposter' : 'wager.help') : 'wager.none')}
              </p>
              {maxWager > 0 ? (
                <div
                  role="group"
                  aria-labelledby="wager-label"
                  className="flex flex-wrap justify-center gap-2 sm:justify-start"
                >
                  {Array.from({ length: maxWager + 1 }, (_, n) => (
                    <Button
                      key={n}
                      type="button"
                      variant={wager === n ? 'default' : 'outline'}
                      className="min-h-11 min-w-11"
                      aria-pressed={wager === n}
                      disabled={selected === 'skip'}
                      onClick={() => setWager(n)}
                    >
                      {n === 0 ? t('wager.zero') : n}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <Button
            type="button"
            size="lg"
            className="min-h-11 w-full sm:max-w-xs sm:self-center"
            disabled={!selected || upToDate}
            aria-label={
              upToDate
                ? undefined
                : selected === 'skip'
                  ? t('voting.confirmAriaSkip')
                  : selected
                    ? t('voting.confirmAriaFor', {
                        name: players.find((x) => x.id === selected)?.name ?? 'player',
                      })
                    : t('voting.confirmAriaSelect')
            }
            onClick={confirm}
          >
            {upToDate ? (
              <>
                <Check className="size-4" />
                {t('voting.voteSubmitted')}
              </>
            ) : (
              t(myVote === null ? 'voting.confirmVote' : 'voting.changeVote')
            )}
          </Button>
          {myVote !== null ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full sm:max-w-xs sm:self-center"
              onClick={() => {
                setSelected(null)
                send({ type: 'CLEAR_VOTE' })
              }}
            >
              {t('voting.undoVote')}
            </Button>
          ) : null}
          <ul className="flex w-full flex-col gap-1.5 text-center text-xs text-muted-foreground sm:text-left">
            {votingPlayers.map((p) => (
              <li key={p.id} className="flex items-center justify-center gap-2 sm:justify-start">
                {p.hasVoted ? (
                  <Check className="size-3.5 shrink-0 text-primary" aria-hidden />
                ) : (
                  <CircleDot className="size-3.5 shrink-0 opacity-40" aria-hidden />
                )}
                <span className="font-medium text-foreground">{p.name}</span>
                <span>{voteLine(p)}</span>
                <ConnectionBadge player={p} pausedAt={gameState.pausedAt} />
              </li>
            ))}
          </ul>
          {isHost ? (
            <Button
              type="button"
              variant="destructive"
              className="min-h-11 w-full sm:max-w-xs sm:self-center"
              onClick={() => setEndGameModalOpen(true)}
            >
              {t('clueReveal.endGameHost')}
            </Button>
          ) : null}
        </CardFooter>
      </Card>
    </GameScreen>
    <ConfirmModal
      open={endGameModalOpen}
      onOpenChange={setEndGameModalOpen}
      title={t('clueReveal.endGameModalTitle')}
      description={t('clueReveal.endGameConfirm')}
      confirmLabel={t('clueReveal.endGameHost')}
      cancelLabel={t('common.cancel')}
      variant="destructive"
      onConfirm={() => send({ type: 'END_GAME' })}
    />
    </Fragment>
  )
}
