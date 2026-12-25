import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { InstallCard } from '@/components/InstallCard'
import { ReplayShare } from '@/components/ReplayShare'
import { ReplayViewer } from '@/components/ReplayViewer'
import { ResultShare } from '@/components/ResultShare'
import { BadgeToast } from '@/components/BadgeToast'
import { CASE_STEPS, CaseClosed } from '@/components/CaseClosed'
import { useStaggeredCount } from '@/hooks/useStaggeredCount'
import { claimNewBadges, keepLocalRound, localRounds } from '@/lib/local-record'
import type { BadgeId } from '@/lib/player-record'
import { cloudRounds } from '@/lib/profile-share'
import { eventLabel, makeReplay } from '@/lib/replay'
import { awardNames, outcomeFor, roundAwards } from '@/lib/round-awards'
import { cue } from '@/sfx/engine'
import { NextRoundPlan } from '../components/NextRoundPlan'
import { SeerTable } from '../components/SpectatorPick'
import { Standings } from '../components/Standings'
import { VoteTally } from '@/components/VoteTally'
import { PairRating } from '../components/PairRating'
import { RuleWheel } from '../components/RuleWheel'
import { GameScreen } from '../components/layout/GameScreen'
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
import { compareStandings } from '../lib/champion-card'
import { categoryLabel } from '../lib/category-label'
import type { AuthUserProps } from './types'
import type { ClientMessage, RoundReceipt } from '../types/game'
import { useStill } from '@/lib/comfort'

type RevealProps = AuthUserProps & {
  isHost: boolean
  send: (msg: ClientMessage) => void
  partyRoomId: string
  roundReceipt: RoundReceipt | null
}

/** Long enough to gasp. */
const BEAT_MS = 1100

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

  // An abandoned round has no ending worth staging.
  const abandoned = gameState.revealReason === 'imposter_left' || gameState.revealReason === 'too_few_players'
  const still = useStill() || abandoned
  const onBeat = useCallback(() => cue('flip'), [])
  const beats = useStaggeredCount(CASE_STEPS, BEAT_MS, still, onBeat)

  const outcome = outcomeFor(me, gameState)
  const told = beats.count >= CASE_STEPS
  const [badges, setBadges] = useState<BadgeId[]>([])
  useEffect(() => {
    if (told && outcome !== 'neutral') cue(outcome === 'won' ? 'win' : 'lose')
  }, [told, outcome])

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
    const wasImposter = me.isImposter || me.role === 'decoy'
    const fresh = keepLocalRound(
      `${partyRoomId}:${gameState.round}:${gameState.stats.roundsCompleted}`,
      {
        w: (gameState.winner === 'imposter') === wasImposter,
        i: wasImposter,
        v: voteWasSkip
          ? 'skip'
          : !me.votedFor
            ? 'none'
            : gameState.players[me.votedFor]?.isImposter
              ? 'right'
              : 'wrong',
        n: playerCount,
        r: gameState.revealReason,
        h: isHost,
        k: gameState.wordPackId || null,
      }
    )
    const saved = recordPlayerRoundIfNeeded({
      receipt: roundReceipt,
      partyRoomId,
      roundIndex: gameState.round,
      winner: gameState.winner,
      // The side they played for: the decoy wins and loses with the imposters.
      wasImposter,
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
    if (fresh) {
      // The account's rounds when there is one, this browser's otherwise.
      void saved
        .then(cloudRounds)
        .catch(() => null)
        .then((rounds) => setBadges(claimNewBadges(rounds ?? localRounds())))
    }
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

  const words = [
    { label: t('reveal.crewWord'), word: gameState.word || '—', imposter: false },
    {
      label: t(categoryOnly ? 'reveal.imposterCategory' : 'reveal.imposterWord'),
      word: (categoryOnly ? categoryLabel(gameState.category, t) : gameState.imposterWord) || '—',
      imposter: true,
    },
  ]
  const awards = roundAwards(gameState)
  const [watching, setWatching] = useState(false)
  const replay = gameState.roundTimeline?.length
    ? makeReplay(gameState, gameState.roundTimeline, VOTE_SKIP_VALUE)
    : null

  return (
    <GameScreen>
      {isSpectator ? (
        <p className="text-center text-sm text-muted-foreground" role="status">
          {t('reveal.spectatorNote')}
        </p>
      ) : null}
      <CaseClosed
        step={beats.count}
        still={still}
        onSkip={beats.finish}
        verdict={winnerLabel}
        outcome={outcome}
        imposters={imposters}
        words={words}
        awards={awards}
      >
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
      </CaseClosed>

      {/* The rest would give the ending away. */}
      {beats.done ? (
        <>
      {abandoned ? null : (
        <ResultShare
          card={{
            verdict: winnerLabel,
            imposters:
              imposters.length > 0
                ? t('result.imposters', { count: imposters.length, names: imposters.map((p) => p.name).join(' & ') })
                : t('result.noImposter'),
            words,
            awards: awards.map((a) => ({ title: t(`reveal.award_${a.id}`), names: awardNames(a) })),
            scores: Object.values(gameState.players)
              .filter((p) => !p.isSpectator)
              .map((p) => ({ id: p.id, name: p.name, points: gameState.scores?.[p.id] ?? 0 }))
              .filter((p) => p.points > 0)
              .sort(compareStandings)
              .slice(0, 4)
              .map((p) => ({ name: p.name, points: t('match.points', { count: p.points }) })),
            url: 'imposter-game.site',
          }}
          imposters={imposters}
          playing={!gameState.matchWinners?.length}
        />
      )}
      <Card className="transition-shadow duration-200 motion-reduce:transition-none">
        <CardHeader>
          <CardTitle className="text-lg">{t('reveal.votesTitle')}</CardTitle>
          <CardDescription>{t('reveal.votesDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <VoteTally votes={gameState.votes} players={gameState.players} />
        </CardContent>
      </Card>

      {gameState.pairPackId ? (
        <PairRating
          ratings={gameState.pairRatings ?? {}}
          userId={me.id}
          onRate={
            me.isSpectator ? undefined : (rating) => send({ type: 'RATE_PAIR', rating })
          }
        />
      ) : null}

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
      {abandoned ? null : <InstallCard />}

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

      {replay ? (
        <Card className="transition-shadow duration-200 motion-reduce:transition-none">
          <CardHeader>
            <CardTitle className="text-lg">{t('reveal.timelineTitle')}</CardTitle>
            <CardDescription>{t('reveal.timelineDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {watching ? (
              <ReplayViewer replay={replay} />
            ) : (
              <Button type="button" variant="outline" className="min-h-11 self-center" onClick={() => setWatching(true)}>
                {t('replay.watch')}
              </Button>
            )}
            <ReplayShare
              link={gameState.replayLink}
              sharerName={gameState.players[gameState.replayLink?.by ?? '']?.name ?? ''}
              canShare={!isSpectator}
              canRemove={isHost || gameState.replayLink?.by === me?.id}
              send={send}
            />
            <ol
              aria-label={t('reveal.timelineTitle')}
              className="relative space-y-3 border-l-2 border-primary/30 pl-5 text-sm"
            >
              {replay.events.map((event, i) => {
                const isPhase = event.kind === 'phase' || event.kind === 'reveal'
                return (
                  <li key={i} className="relative min-w-0">
                    <span
                      aria-hidden
                      className={`absolute top-1.5 -left-[1.65rem] size-2.5 rounded-full ${
                        isPhase ? 'bg-primary' : 'bg-accent-foreground/40'
                      }`}
                    />
                    <span
                      className={`break-words ${
                        isPhase ? 'font-semibold text-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      {eventLabel(event, replay, t)}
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
        </>
      ) : null}
      <BadgeToast badges={told ? badges : []} />
    </GameScreen>
  )
}
