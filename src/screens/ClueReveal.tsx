import { ClueMutatorRule } from '../components/ClueMutatorRule'
import { Fragment, useCallback, useState, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { FastForward, Minus, ThumbsDown } from 'lucide-react'

import { SuspicionIcon } from '@/components/icons'

import { ConfirmModal } from '@/components/ConfirmModal'
import { ConnectionBadge } from '../components/Connection'
import { ReactionTray } from '@/components/ReactionTray'
import { SeatedTable } from '@/components/SeatedTable'
import { useStaggeredCount } from '@/hooks/useStaggeredCount'
import { cn } from '@/lib/utils'
import { cue } from '@/sfx/engine'
import { Avatar } from '../components/Avatar'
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
import type { ClientMessage, Player } from '../types/game'
import type { AuthUserProps } from './types'
import { useStill } from '@/lib/comfort'
import { SPRING } from '@/lib/motion'

type ClueRevealProps = AuthUserProps & {
  me: Player
  send: (msg: ClientMessage) => void
  isHost: boolean
  partyErrorCode?: string | null
  onDismissPartyError?: () => void
}

/** One clue turns over every this often. */
const FLIP_MS = 450
/** Marks it takes for a card to run as hot as it goes. */
const MAX_HEAT = 5

export default function ClueReveal({
  gameState,
  me,
  send,
  isHost,
  partyErrorCode,
  onDismissPartyError,
}: ClueRevealProps) {
  const { t } = useTranslation()
  const [endGameModalOpen, setEndGameModalOpen] = useState(false)
  const players = Object.values(gameState.players).filter((p) => !p.isSpectator)
  const isSpectator = me.isSpectator === true
  const lastCycle = gameState.clueCycle >= gameState.gameSettings.maxClueRounds

  const still = useStill()
  const onFlip = useCallback(() => cue('flip'), [])
  const flips = useStaggeredCount(players.length, FLIP_MS, still, onFlip)

  const partyErr = (() => {
    switch (partyErrorCode) {
      case 'CLUE_PROFANITY':
        return t('game.clueProfanity')
      case 'INVALID_CLUE':
        return t('game.invalidClue')
      case 'CLUE_STRICT_REJECTED':
        return t('game.invalidClueStrict')
      case 'CALL_VOTE_LIMIT':
        return t('game.callVoteLimit')
      default:
        return null
    }
  })()

  return (
    <Fragment>
    <GameScreen>
      {partyErr ? (
        <Alert variant="destructive">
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

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge variant="secondary">{t('clueReveal.badge')}</Badge>
        <Badge variant="outline" className="tabular-nums">
          {t('game.clueCycle', {
            current: gameState.clueCycle,
            max: gameState.gameSettings.maxClueRounds,
          })}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">
            {t('clueReveal.title')}
          </CardTitle>
          <CardDescription>{t('clueReveal.desc')}</CardDescription>
          {gameState.gameSettings.newWordPairEachClueCycle && !lastCycle ? (
            <p className="pt-1 text-xs text-muted-foreground">{t('clueReveal.newPairNextCycleHint')}</p>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ClueMutatorRule mutator={gameState.mutator} />
          {still ? null : (
            <Button
              type="button"
              variant="outline"
              // Keeps its space when done, so the table doesn't jump.
              className={cn('min-h-11 self-center', flips.done && 'invisible')}
              onClick={flips.finish}
            >
              <FastForward aria-hidden />
              {t('clueReveal.showAll')}
            </Button>
          )}
          <SeatedTable
            label={t('clueReveal.title')}
            centre={t('seats.centreClues')}
            meId={me.id}
            pointing={gameState.pointing}
            seats={players.map((p, i) => {
              const faceUp = i < flips.count
              const clue = gameState.revealedClues[p.id] ?? ''
              const marks = gameState.suspicion[p.id] ?? 0
              const target = gameState.players[gameState.pointing?.[p.id] ?? '']
              return {
                id: p.id,
                className: marks > 0 ? 'border-stamp' : undefined,
                heat: Math.min(1, marks / MAX_HEAT),
                content: (
                  <>
                    {/* Each new mark gives them another shiver, harder the more there are. */}
                    <span key={marks} className={cn('lively shrink-0', marks > 0 && 'shiver')} style={{ '--late': `${i * -1.7}s`, '--marks': Math.min(marks, MAX_HEAT) } as CSSProperties}>
                      <Avatar user={{ id: p.id, name: p.name, avatar: p.avatar }} size={36} glide />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1 @3xl:group-data-[ring]/table:w-full @3xl:group-data-[ring]/table:items-center">
                      <p className="flex max-w-full flex-wrap items-center gap-x-1.5 font-medium text-foreground @3xl:group-data-[ring]/table:justify-center">
                        <span className="truncate">{p.name}</span>
                        <ConnectionBadge player={p} />
                      </p>
                      <p className="max-w-full">
                        <motion.span
                          key={faceUp ? 'face' : 'back'}
                          initial={still || !faceUp ? false : { rotateX: -90 }}
                          animate={{ rotateX: 0 }}
                          transition={SPRING.flip}
                          className={cn('evidence-tag max-w-full break-words', !faceUp && 'evidence-tag-back')}
                        >
                          <span className={faceUp ? 'typed' : 'invisible'}>
                            {clue || t(p.muted ? 'table.hiddenClue' : 'clueReveal.noClue')}
                          </span>
                        </motion.span>
                      </p>
                      {target ? (
                        <p className="max-w-full truncate text-xs text-muted-foreground @3xl:group-data-[ring]/table:sr-only">
                          {t('seats.pointsAt', { name: target.name })}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex w-full flex-wrap items-center justify-end gap-2 empty:hidden @3xl:group-data-[ring]/table:justify-center">
                      {marks > 0 ? (
                        <Badge variant="outline" className="mr-auto gap-1 bg-card tabular-nums @3xl:group-data-[ring]/table:absolute @3xl:group-data-[ring]/table:-top-3 @3xl:group-data-[ring]/table:right-2 @3xl:group-data-[ring]/table:mr-0 @3xl:group-data-[ring]/table:border-stamp">
                          <SuspicionIcon className="text-stamp" />
                          {t('clueReveal.suspicionCount', { count: marks })}
                        </Badge>
                      ) : null}
                      {!isSpectator && p.id !== me.id ? (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="min-h-11"
                            aria-label={t('seats.suspectAria', { name: p.name })}
                            onClick={() => {
                              onDismissPartyError?.()
                              cue('suspicion')
                              send({ type: 'BUMP_SUSPICION', targetId: p.id })
                            }}
                          >
                            <ThumbsDown className="size-4" aria-hidden />
                            {t('clueReveal.suspicion')}
                          </Button>
                          {marks > 0 ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="size-11"
                              aria-label={t('seats.unsuspectAria', { name: p.name })}
                              onClick={() => {
                                onDismissPartyError?.()
                                send({ type: 'REDUCE_SUSPICION', targetId: p.id })
                              }}
                            >
                              <Minus className="size-4" aria-hidden />
                            </Button>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </>
                ),
              }
            })}
          />
          <ReactionTray players={gameState.players} canReact={!isSpectator} send={send} />
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full sm:w-auto"
          disabled={isSpectator}
          onClick={() => send({ type: 'CALL_VOTE' })}
        >
          {t('clueReveal.callVote')}
        </Button>
        {isHost ? (
          <Button
            type="button"
            variant="destructive"
            className="min-h-11 w-full sm:w-auto"
            onClick={() => setEndGameModalOpen(true)}
          >
            {t('clueReveal.endGameHost')}
          </Button>
        ) : null}
        {isHost ? (
          <Button
            type="button"
            className="min-h-11 w-full sm:w-auto"
            onClick={() => send({ type: 'CONTINUE_CLUE_REVEAL' })}
          >
            {lastCycle ? t('clueReveal.continueToVoting') : t('clueReveal.nextClueRound')}
          </Button>
        ) : (
          <p className="text-center text-sm text-muted-foreground sm:self-center">
            {lastCycle ? t('clueReveal.waitHostVoting') : t('clueReveal.waitHostNext')}
          </p>
        )}
      </div>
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
