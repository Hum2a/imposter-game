import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Trophy } from 'lucide-react'
import FuzzyText from '@/components/FuzzyText'
import { PlaygroundFrame } from '@/components/fun/PlaygroundFrame'

import { Avatar } from '../components/Avatar'
import { NextRoundPlan } from '../components/NextRoundPlan'
import { SeerTable } from '../components/SpectatorPick'
import { Standings } from '../components/Standings'
import { PairRating } from '../components/PairRating'
import { RuleWheel } from '../components/RuleWheel'
import { GameScreen } from '../components/layout/GameScreen'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { recordPlayerRoundIfNeeded } from '@/lib/record-player-round'
import { VOTE_SKIP_VALUE } from '../types/game'
import { categoryLabel } from '../lib/category-label'
import type { AuthUserProps } from './types'
import type { ClientMessage, RoundEvent, RoundReceipt } from '../types/game'

type RevealProps = AuthUserProps & {
  isHost: boolean
  send: (msg: ClientMessage) => void
  partyRoomId: string
  roundReceipt: RoundReceipt | null
}

function timelineLabel(
  event: RoundEvent,
  nameOf: (id: string | undefined) => string,
  t: (key: string, opts?: Record<string, unknown>) => string
): string {
  switch (event.kind) {
    case 'phase':
      if (event.phase === 'clue_write')
        return t('reveal.timelinePhaseClueWrite', { cycle: event.cycle ?? 1 })
      if (event.phase === 'clue_reveal')
        return t('reveal.timelinePhaseClueReveal', { cycle: event.cycle ?? 1 })
      if (event.phase === 'discussion') return t('reveal.timelinePhaseDiscussion')
      if (event.phase === 'defence') return t('reveal.timelinePhaseDefence')
      if (event.phase === 'final_guess') return t('reveal.timelinePhaseFinalGuess')
      return t('reveal.timelinePhaseVoting')
    case 'clue':
      return event.clue
        ? t('reveal.timelineClue', { name: nameOf(event.playerId), clue: event.clue })
        : t('reveal.timelineNoClue', { name: nameOf(event.playerId) })
    case 'call_vote':
      return t('reveal.timelineCallVote', { name: nameOf(event.playerId) })
    case 'vote':
      return event.targetId === VOTE_SKIP_VALUE
        ? t('reveal.timelineVoteSkip', { name: nameOf(event.playerId) })
        : t('reveal.timelineVote', {
            name: nameOf(event.playerId),
            target: nameOf(event.targetId),
          })
    case 'timeout':
      return event.phase === 'voting'
        ? t('reveal.timelineTimeoutVote')
        : t('reveal.timelineTimeoutClue')
    case 'final_guess':
      return event.clue
        ? t('reveal.finalGuessMade', { name: nameOf(event.playerId), guess: event.clue })
        : t('reveal.finalGuessTimeout', { name: nameOf(event.playerId) })
    case 'defence':
      return event.clue
        ? t('reveal.timelineDefence', { name: nameOf(event.playerId), text: event.clue })
        : t('reveal.timelineNoDefence', { name: nameOf(event.playerId) })
    case 'skip_return':
      return t('reveal.timelineSkipReturn')
    case 'reveal':
      if (event.voided) return t('reveal.timelineRevealVoid')
      if (event.special === 'twist') return t('reveal.timelineRevealTwist')
      if (event.special === 'jester_won') return t('reveal.jesterWon')
      return event.winner === 'crew'
        ? t('reveal.timelineRevealCrew')
        : t('reveal.timelineRevealImposter')
  }
}

export default function Reveal({
  gameState,
  isHost,
  send,
  auth,
  partyRoomId,
  roundReceipt,
}: RevealProps) {
  const { t } = useTranslation()
  const me = gameState.players[auth.user.id]
  const isSpectator = me?.isSpectator === true
  const categoryOnly = gameState.gameSettings.categoryOnly
  const imposters = Object.values(gameState.players).filter((p) => p.isImposter)
  const roles = Object.values(gameState.players).filter((p) => p.role)

  useEffect(() => {
    // Abandoned rounds have no winner and do not count.
    if (!me || me.isSpectator || gameState.winner === null) return
    const activePlayers = Object.values(gameState.players).filter((p) => !p.isSpectator)
    // Rounds with bots are practice and never reach the player's history.
    if (activePlayers.some((p) => p.isBot)) return
    if (gameState.signedResults && !roundReceipt) return
    const playerCount = activePlayers.length
    const imposterPlayers = activePlayers.filter((p) => p.isImposter)
    const voteWasSkip = me.votedFor === VOTE_SKIP_VALUE
    const votedTargetName =
      me.votedFor && me.votedFor !== VOTE_SKIP_VALUE
        ? gameState.players[me.votedFor]?.name?.trim().slice(0, 80) ?? null
        : null
    void recordPlayerRoundIfNeeded({
      receipt: roundReceipt,
      partyRoomId,
      roundIndex: gameState.round,
      winner: gameState.winner,
      // The side they played for: the decoy wins and loses with the imposters.
      wasImposter: me.isImposter || me.role === 'decoy',
      votedFor: me.votedFor,
      revealReason: gameState.revealReason,
      wasHost: isHost,
      playerCount,
      wordPackId: gameState.wordPackId,
      clueCycle: gameState.clueCycle,
      maxClueRounds: gameState.gameSettings.maxClueRounds,
      writeSeconds: gameState.gameSettings.writeSeconds,
      voteWasSkip,
      imposterPlayerId: imposterPlayers[0]?.id ?? null,
      imposterDisplayName: 
        imposterPlayers
          .map((p) => p.name)
          .join(' & ')
          .trim()
          .slice(0, 80) || null,
      votedTargetName,
      roomCrewWins: gameState.stats.crewWins,
      roomImposterWins: gameState.stats.imposterWins,
      roomRoundsCompleted: gameState.stats.roundsCompleted,
    })
  }, [
    partyRoomId,
    roundReceipt,
    gameState.signedResults,
    gameState.round,
    gameState.winner,
    gameState.revealReason,
    gameState.wordPackId,
    gameState.clueCycle,
    gameState.gameSettings.maxClueRounds,
    gameState.gameSettings.writeSeconds,
    gameState.stats.crewWins,
    gameState.stats.imposterWins,
    gameState.stats.roundsCompleted,
    gameState.players,
    isHost,
    me,
  ])

  const winnerLabel =
    gameState.winner === 'crew'
      ? t('reveal.crewWins')
      : gameState.winner === 'imposter'
        ? gameState.revealReason === 'wrong_accusation'
          ? t('reveal.wrongAccusation')
          : gameState.revealReason === 'imposter_stole'
            ? t('reveal.imposterStole')
            : t('reveal.imposterWins')
        : gameState.revealReason === 'twist'
          ? t(gameState.twist === 'no_imposter' ? 'reveal.twistNone' : 'reveal.twistAll')
        : gameState.revealReason === 'jester_won'
          ? t('reveal.jesterWon')
        : gameState.revealReason === 'imposter_left'
          ? t('reveal.imposterLeft', { name: gameState.departedName ?? '' })
          : gameState.revealReason === 'too_few_players'
            ? t('reveal.tooFewPlayers', { name: gameState.departedName ?? '' })
            : t('reveal.noVotes')

  return (
    <GameScreen>
      {isSpectator ? (
        <p className="text-center text-sm text-muted-foreground" role="status">
          {t('reveal.spectatorNote')}
        </p>
      ) : null}
      <Card className="transition-shadow duration-200 motion-reduce:transition-none">
        <CardHeader className="text-center">
          <Badge variant="outline">{t('reveal.roundOver')}</Badge>
          <CardTitle className="flex items-center justify-center gap-2 text-3xl">
            <Trophy className="size-8 text-primary" aria-hidden />
            {t('reveal.title')}
          </CardTitle>
          <CardDescription className="flex justify-center text-lg font-medium text-foreground">
            <FuzzyText fontSize={28} color="#7c3aed" className="max-w-full">
              {winnerLabel}
            </FuzzyText>
          </CardDescription>
          {gameState.revealReason === 'twist' ? (
            <p className="text-sm text-muted-foreground">
              {gameState.twist === 'all_imposters'
                ? t('reveal.twistAllDesc')
                : gameState.accusedId
                  ? t('reveal.twistNoneAccused', {
                      name: gameState.players[gameState.accusedId]?.name ?? '',
                    })
                  : t('reveal.twistNoneSkipped')}{' '}
              {t('reveal.twistNoScore')}
            </p>
          ) : null}
          {gameState.finalGuess ? (
            <p className="text-sm text-muted-foreground">
              {gameState.finalGuess.text
                ? t('reveal.finalGuessMade', {
                    name: gameState.finalGuess.name,
                    guess: gameState.finalGuess.text,
                  })
                : t('reveal.finalGuessTimeout', { name: gameState.finalGuess.name })}
            </p>
          ) : null}
          {gameState.voteTied ? (
            <p className="text-sm text-muted-foreground">{t('reveal.voteTied')}</p>
          ) : null}
        </CardHeader>
      </Card>

      <Standings
        title={t('match.title')}
        rows={Object.values(gameState.players)
          .filter((p) => !p.isSpectator)
          .map((p) => ({
            id: p.id,
            name: p.name,
            points: gameState.scores?.[p.id] ?? 0,
            ...(gameState.gameSettings.seriesRounds > 0 ? gameState.tally?.[p.id] : {}),
          }))}
        target={gameState.gameSettings.matchTarget}
        seriesRounds={gameState.gameSettings.seriesRounds}
        roundsScored={gameState.roundsScored}
        roundPoints={gameState.roundPoints}
        winners={gameState.matchWinners}
      />
      <SeerTable gameState={gameState} myId={me.id} />

      {imposters.length > 0 ? (
        <Card className="border-destructive/40 bg-destructive/5 transition-shadow duration-200 motion-reduce:transition-none">
          <CardHeader>
            <CardTitle className="text-lg text-destructive">
              {t(imposters.length > 1 ? 'reveal.imposterCardTitleMany' : 'reveal.imposterCardTitle')}
            </CardTitle>
            <CardDescription>{t('reveal.imposterCardDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-3 pb-8">
            <ul className="flex flex-wrap justify-center gap-8">
              {imposters.map((p) => (
                <li key={p.id} className="flex flex-col items-center gap-3">
                  <Avatar
                    user={{ id: p.id, name: p.name, avatar: p.avatar }}
                    size={80}
                    className="border-2 border-destructive/40"
                  />
                  <p className="text-2xl font-semibold text-foreground">{p.name}</p>
                </li>
              ))}
            </ul>
            <PlaygroundFrame id="suspect-card-reveal" />
          </CardContent>
        </Card>
      ) : null}

      {roles.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t('reveal.rolesTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {roles.map((p) => (
                <li key={p.id} className="rounded-md border border-border/60 px-3 py-2">
                  <span className="font-medium text-foreground">{p.name}</span>{' '}
                  <span className="text-muted-foreground">{t(`roles.${p.role}`)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {Object.keys(gameState.revealedClues).length > 0 ? (
        <Card className="transition-shadow duration-200 motion-reduce:transition-none">
          <CardHeader>
            <CardTitle className="text-lg">{t('reveal.cluesFromRoundTitle')}</CardTitle>
            <CardDescription>{t('reveal.cluesFromRoundDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {Object.entries(gameState.revealedClues).map(([pid, clue]) => {
                const pl = gameState.players[pid]
                return (
                  <li
                    key={pid}
                    className="flex flex-wrap items-baseline gap-x-2 rounded-md border border-border/60 px-3 py-2"
                  >
                    <span className="font-medium text-foreground">{pl?.name ?? pid}</span>
                    <span className="text-muted-foreground">—</span>
                    <span>{clue || t(pl?.muted ? 'table.hiddenClue' : 'clueReveal.noClue')}</span>
                  </li>
                )
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card className="transition-shadow duration-200 motion-reduce:transition-none">
        <CardHeader>
          <CardTitle className="text-lg">{t('reveal.wordsTitle')}</CardTitle>
          <CardDescription>{t('reveal.wordsDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex flex-col gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
            <span className="text-xs font-medium uppercase tracking-wide text-emerald-900/80 dark:text-emerald-100/80">
              {t('reveal.crewWord')}
            </span>
            <span className="text-lg font-semibold text-foreground">
              {gameState.word || '—'}
            </span>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-4 py-3">
            <span className="text-xs font-medium uppercase tracking-wide text-rose-900/80 dark:text-rose-100/80">
              {t(categoryOnly ? 'reveal.imposterCategory' : 'reveal.imposterWord')}
            </span>
            <span className="text-lg font-semibold text-foreground">
              {(categoryOnly ? categoryLabel(gameState.category, t) : gameState.imposterWord) ||
                '—'}
            </span>
          </div>
          {gameState.pairPackId ? (
            <PairRating
              ratings={gameState.pairRatings ?? {}}
              userId={me.id}
              onRate={
                me.isSpectator ? undefined : (rating) => send({ type: 'RATE_PAIR', rating })
              }
            />
          ) : null}
        </CardContent>
      </Card>

      <Card className="transition-shadow duration-200 motion-reduce:transition-none">
        <CardHeader>
          <CardTitle className="text-lg">{t('reveal.votesTitle')}</CardTitle>
          <CardDescription>{t('reveal.votesDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm">
            {Object.entries(gameState.votes).map(([voterId, targetId]) => {
              const voter = gameState.players[voterId]
              const target =
                targetId === VOTE_SKIP_VALUE ? null : gameState.players[targetId]
              const skip = targetId === VOTE_SKIP_VALUE
              const votedImposter = !skip && target?.isImposter === true
              const borderClass = skip
                ? 'border-l-amber-500/80 bg-amber-500/5'
                : votedImposter
                  ? 'border-l-emerald-500/80 bg-emerald-500/5'
                  : 'border-l-primary/50 bg-primary/5'
              return (
                <li
                  key={voterId}
                  className={`flex flex-wrap items-baseline gap-x-2 rounded-md border border-border/60 border-l-4 px-3 py-2 transition-colors duration-150 motion-reduce:transition-none ${borderClass}`}
                >
                  <span className="font-medium text-foreground">
                    {voter?.name ?? voterId}
                  </span>
                  <span className="text-muted-foreground">→</span>
                  <span className={skip ? 'font-medium text-amber-800 dark:text-amber-200' : ''}>
                    {skip
                      ? t('voting.skipVote')
                      : (target?.name ?? targetId)}
                  </span>
                </li>
              )
            })}
            {Object.keys(gameState.votes).length === 0 ? (
              <li className="text-muted-foreground">{t('reveal.noVotesList')}</li>
            ) : null}
          </ul>
        </CardContent>
      </Card>


      {gameState.roundTimeline && gameState.roundTimeline.length > 0 ? (
        <Card className="transition-shadow duration-200 motion-reduce:transition-none">
          <CardHeader>
            <CardTitle className="text-lg">{t('reveal.timelineTitle')}</CardTitle>
            <CardDescription>{t('reveal.timelineDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <ol
              aria-label={t('reveal.timelineTitle')}
              className="relative space-y-3 border-l-2 border-primary/30 pl-5 text-sm"
            >
              {[...gameState.roundTimeline]
                .sort((a, b) => a.seq - b.seq)
                .map((event) => {
                  const isPhase = event.kind === 'phase' || event.kind === 'reveal'
                  return (
                    <li key={event.seq} className="relative min-w-0">
                      <span
                        aria-hidden
                        className={`absolute top-1.5 -left-[1.65rem] size-2.5 rounded-full ${
                          isPhase ? 'bg-primary' : 'bg-accent-foreground/40'
                        }`}
                      />
                      <span
                        className={`break-words ${
                          isPhase
                            ? 'font-semibold text-foreground'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {timelineLabel(
                          event,
                          (id) => (id ? (gameState.players[id]?.name ?? id) : ''),
                          t
                        )}
                      </span>
                    </li>
                  )
                })}
            </ol>
          </CardContent>
        </Card>
      ) : null}

      {gameState.wheelNext ? (
        <RuleWheel
          key={`${gameState.round}-${gameState.wheelNext.respun}`}
          result={gameState.wheelNext}
          onRespin={isHost ? () => send({ type: 'RESPIN_WHEEL' }) : undefined}
        />
      ) : null}

      <NextRoundPlan gameState={gameState} isHost={isHost} send={send} />

      {isHost ? (
        <Card className="transition-shadow duration-200 motion-reduce:transition-none">
          <CardHeader>
            <CardTitle className="text-lg">{t('reveal.hostTitle')}</CardTitle>
            <CardDescription>{t('reveal.hostDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button
              type="button"
              size="lg"
              className="min-h-11 w-full sm:w-auto"
              aria-label={gameState.matchWinners?.length ? undefined : t('reveal.nextRoundAria')}
              onClick={() => send({ type: 'NEXT_ROUND' })}
            >
              {t(gameState.matchWinners?.length ? 'match.newMatch' : 'reveal.nextRound')}
            </Button>
            {gameState.gameSettings.rotateHostEachRound ? (
              <p className="w-full text-xs text-muted-foreground sm:order-last sm:basis-full">
                {t('reveal.nextRoundRotatesHostHint')}
              </p>
            ) : null}
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="min-h-11 w-full sm:w-auto"
              aria-label={t('reveal.backLobbyAria')}
              onClick={() => send({ type: 'BACK_TO_LOBBY' })}
            >
              {t('reveal.backLobby')}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <p className="text-center text-sm text-muted-foreground">{t('reveal.waitingHost')}</p>
      )}
    </GameScreen>
  )
}
