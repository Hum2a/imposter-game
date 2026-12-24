import { useCallback, useEffect, useRef, useState } from 'react'
import PartySocket from 'partysocket'
import { DEFAULT_WORD_PACK_ID } from '../data/word-pack-options'
import { isDiscordActivity } from '@/lib/discord-context'
import { normalizedPartyKitHost, partySocketConnectOptions } from '@/lib/partykit-host'
import { savePairFeedback } from '../lib/pair-feedback'
import type { Category, ClientMessage, GameSettings, GameState, RoundReceipt, RoomStats } from '../types/game'

const defaultStats = (): RoomStats => ({
  roundsCompleted: 0,
  crewWins: 0,
  steals: 0,
  imposterWins: 0,
})

const defaultGameSettings = (): GameSettings => ({
  writeSeconds: 20,
  maxClueRounds: 5,
  voteSeconds: 90,
  newWordPairEachClueCycle: false,
  rotateHostEachRound: false,
  strictTurnOrder: false,
  twoImposters: false,
  finalGuess: true,
  categoryOnly: false,
  chaosRounds: false,
  roleDetective: false,
  roleJester: false,
  roleDecoy: false,
  clueMutators: false,
  wagers: false,
  matchTarget: 0,
  seriesRounds: 0,
  discussionSeconds: 0,
  wordLevel: 'any',
  defence: false,
  wheel: false,
})

function mergeGameSettings(raw: unknown): GameSettings {
  const d = defaultGameSettings()
  if (!raw || typeof raw !== 'object') return d
  const g = raw as Record<string, unknown>
  const ws = g.writeSeconds
  const mr = g.maxClueRounds
  const vs = g.voteSeconds
  const nw = g.newWordPairEachClueCycle
  const rh = g.rotateHostEachRound
  const st = g.strictTurnOrder
  const ti = g.twoImposters
  const fg = g.finalGuess
  const co = g.categoryOnly
  const cr = g.chaosRounds
  return {
    writeSeconds:
      typeof ws === 'number' && Number.isFinite(ws) ? Math.min(120, Math.max(10, Math.round(ws))) : d.writeSeconds,
    maxClueRounds:
      typeof mr === 'number' && Number.isFinite(mr) ? Math.min(20, Math.max(1, Math.round(mr))) : d.maxClueRounds,
    voteSeconds:
      typeof vs === 'number' && Number.isFinite(vs) ? Math.min(180, Math.max(15, Math.round(vs))) : d.voteSeconds,
    newWordPairEachClueCycle:
      typeof nw === 'boolean' ? nw : d.newWordPairEachClueCycle,
    rotateHostEachRound: typeof rh === 'boolean' ? rh : d.rotateHostEachRound,
    strictTurnOrder: typeof st === 'boolean' ? st : d.strictTurnOrder,
    twoImposters: typeof ti === 'boolean' ? ti : d.twoImposters,
    finalGuess: typeof fg === 'boolean' ? fg : d.finalGuess,
    categoryOnly: typeof co === 'boolean' ? co : d.categoryOnly,
    chaosRounds: typeof cr === 'boolean' ? cr : d.chaosRounds,
    roleDetective: g.roleDetective === true,
    roleJester: g.roleJester === true,
    roleDecoy: g.roleDecoy === true,
    clueMutators: g.clueMutators === true,
    wagers: g.wagers === true,
    matchTarget: typeof g.matchTarget === 'number' ? g.matchTarget : d.matchTarget,
    seriesRounds: typeof g.seriesRounds === 'number' ? g.seriesRounds : d.seriesRounds,
    discussionSeconds:
      typeof g.discussionSeconds === 'number' ? g.discussionSeconds : d.discussionSeconds,
    wordLevel: g.wordLevel === 'easy' || g.wordLevel === 'hard' ? g.wordLevel : d.wordLevel,
    defence: g.defence === true,
    wheel: g.wheel === true,
  }
}

export type PartyConnectionState = 'idle' | 'connecting' | 'open' | 'closed'

export function useParty(roomId: string | undefined, userId: string | undefined) {
  const socketRef = useRef<PartySocket | null>(null)
  const [gameState, setGameState] = useState<GameState | null>(null)
  const [socketPhase, setSocketPhase] = useState<'connecting' | 'open' | 'closed'>('connecting')
  const [socketOpenNonce, setSocketOpenNonce] = useState(0)
  const [partyErrorCode, setPartyErrorCode] = useState<string | null>(null)
  const [roundReceipt, setRoundReceipt] = useState<RoundReceipt | null>(null)

  const connection: PartyConnectionState =
    roomId && userId ? socketPhase : 'idle'

  useEffect(() => {
    if (!roomId || !userId) return

    const configuredHost = normalizedPartyKitHost()
    if (!configuredHost) {
      console.warn('VITE_PARTYKIT_HOST is not set or empty after normalizing')
      return
    }
    const endpoint = partySocketConnectOptions({
      configuredHost,
      discordActivity: isDiscordActivity(),
      pageHost: typeof window !== 'undefined' ? window.location.host : undefined,
      pageProtocol: typeof window !== 'undefined' ? window.location.protocol : undefined,
    })

    const ws = new PartySocket({
      host: endpoint.host,
      party: endpoint.party,
      ...(endpoint.protocol ? { protocol: endpoint.protocol } : {}),
      ...(endpoint.prefix ? { prefix: endpoint.prefix } : {}),
      room: roomId,
    })

    socketRef.current = ws
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- PartySocket lifecycle; must reset phase before async open */
    setSocketPhase('connecting')
    setPartyErrorCode(null)

    const onOpen = () => {
      setSocketPhase('open')
      setSocketOpenNonce((n) => n + 1)
    }
    const onClose = () => {
      setSocketPhase('closed')
    }

    ws.addEventListener('open', onOpen)
    ws.addEventListener('close', onClose)

    ws.onmessage = (e: MessageEvent<string>) => {
      try {
        const raw = JSON.parse(e.data) as Record<string, unknown>
        if (raw.type === 'ERROR') {
          const code = typeof raw.code === 'string' ? raw.code : 'UNKNOWN'
          setPartyErrorCode(code)
          console.warn('[party]', raw)
          return
        }
        if (raw.type === 'ROUND_RECEIPT') {
          if (typeof raw.payload === 'string' && typeof raw.signature === 'string') {
            setRoundReceipt({ payload: raw.payload, signature: raw.signature })
          }
          return
        }
        if (raw.type === 'PAIR_FEEDBACK') {
          if (typeof raw.payload === 'string' && typeof raw.signature === 'string') {
            void savePairFeedback({ payload: raw.payload, signature: raw.signature })
          }
          return
        }
        const g = raw as Partial<GameState>
        if (typeof g.phase !== 'string') return
        if (g.phase !== 'reveal') setRoundReceipt(null)
        // Refused sockets still receive table broadcasts; stay refused until seated.
        setPartyErrorCode((prev) =>
          prev === 'SEAT_TAKEN' && g.viewerId !== userId ? prev : null
        )

        const rr = g.revealReason
        const revealReason =
          rr === 'wrong_accusation' ||
          rr === 'caught_imposter' ||
          rr === 'imposter_stole' ||
          rr === 'twist' ||
          rr === 'jester_won' ||
          rr === 'imposter_left' ||
          rr === 'too_few_players'
            ? rr
            : null

        const clueEndsAt =
          g.clueEndsAt === null || typeof g.clueEndsAt === 'number' ? g.clueEndsAt : null
        const voteEndsAt =
          g.voteEndsAt === null || typeof g.voteEndsAt === 'number' ? g.voteEndsAt : null

        setGameState({
          ...(g as GameState),
          stats: { ...defaultStats(), ...g.stats },
          hasCustomNextRound: g.hasCustomNextRound === true,
          wordPackId:
            typeof g.wordPackId === 'string' && g.wordPackId.length > 0
              ? g.wordPackId
              : DEFAULT_WORD_PACK_ID,
          gameSettings: mergeGameSettings(g.gameSettings),
          clueCycle: typeof g.clueCycle === 'number' && g.clueCycle >= 1 ? g.clueCycle : 1,
          clueEndsAt,
          voteEndsAt,
          revealedClues:
            g.revealedClues && typeof g.revealedClues === 'object'
              ? (g.revealedClues as Record<string, string>)
              : {},
          suspicion:
            g.suspicion && typeof g.suspicion === 'object'
              ? (g.suspicion as Record<string, number>)
              : {},
          revealReason,
          voteSession: typeof g.voteSession === 'number' && g.voteSession >= 0 ? g.voteSession : 0,
          myClue:
            g.myClue === null || typeof g.myClue === 'string' ? g.myClue : undefined,
          cluesSubmitted:
            g.cluesSubmitted && typeof g.cluesSubmitted === 'object'
              ? (g.cluesSubmitted as Record<string, boolean>)
              : undefined,
          clueStrictWord: typeof g.clueStrictWord === 'boolean' ? g.clueStrictWord : undefined,
          nextRoundWords: (() => {
            const nw = g.nextRoundWords
            if (
              nw &&
              typeof nw === 'object' &&
              typeof (nw as { word?: unknown }).word === 'string' &&
              typeof (nw as { imposterWord?: unknown }).imposterWord === 'string'
            ) {
              return {
                word: (nw as { word: string }).word,
                imposterWord: (nw as { imposterWord: string }).imposterWord,
                category: (nw as { category?: Category | null }).category ?? null,
              }
            }
            return undefined
          })(),
        })
      } catch {
        /* ignore */
      }
    }

    return () => {
      ws.removeEventListener('open', onOpen)
      ws.removeEventListener('close', onClose)
      ws.close()
      socketRef.current = null
    }
  }, [roomId, userId])

  const send = useCallback((msg: ClientMessage) => {
    socketRef.current?.send(JSON.stringify(msg))
  }, [])

  const clearPartyError = useCallback(() => setPartyErrorCode(null), [])

  return {
    gameState,
    send,
    connection,
    socketOpenNonce,
    partyErrorCode,
    clearPartyError,
    roundReceipt,
  }
}
