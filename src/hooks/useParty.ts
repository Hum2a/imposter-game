import { useCallback, useEffect, useRef, useState } from 'react'
import PartySocket from 'partysocket'
import { isReaction, showReaction } from '@/lib/reactions'
import { DEFAULT_WORD_PACK_ID } from '../data/word-pack-options'
import { isDiscordActivity } from '@/lib/discord-context'
import { normalizedPartyKitHost, partySocketConnectOptions } from '@/lib/partykit-host'
import { noteServerProtocol } from '@/lib/offline'
import { startHeartbeat } from '@/lib/heartbeat'
import { shareSame } from '@/lib/share-same'
import { savePairFeedback } from '../lib/pair-feedback'
import { PONG } from '../../server/src/protocol'
import type { Category, ClientMessage, GameSettings, GameState, RoundReceipt, RoomStats, SeatCode } from '../types/game'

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

/** The server has taken this socket off the table for good. */
const REMOVED = ['KICKED', 'BANNED', 'BLOCKED', 'SEAT_MOVED', 'OLD_CLIENT', 'QUIET']
/** Refused for now: this lasts until the server seats them. */
const WAITING = ['SEAT_TAKEN', 'FULL']

export type SeatClaim = { ok: true; name: string; avatar: string } | { ok: false }

export type PartyConnectionState = 'idle' | 'connecting' | 'open' | 'closed'

export function useParty(roomId: string | undefined, userId: string | undefined) {
  const socketRef = useRef<PartySocket | null>(null)
  const [gameState, setGameState] = useState<GameState | null>(null)
  const [socketPhase, setSocketPhase] = useState<'connecting' | 'open' | 'closed'>('connecting')
  const [socketOpenNonce, setSocketOpenNonce] = useState(0)
  const [partyErrorCode, setPartyErrorCode] = useState<string | null>(null)
  const [roundReceipt, setRoundReceipt] = useState<RoundReceipt | null>(null)
  const [seatCode, setSeatCode] = useState<SeatCode | null>(null)
  const [seatClaim, setSeatClaim] = useState<SeatClaim | null>(null)

  const connection: PartyConnectionState = roomId ? socketPhase : 'idle'

  // The door opens while Discord is still saying who this is. Somebody who becomes another player gets a new one.
  const [who, setWho] = useState({ id: userId, visit: 0 })
  if (who.id !== userId) setWho({ id: userId, visit: who.id === undefined ? who.visit : who.visit + 1 })
  const me = useRef(userId)
  useEffect(() => {
    me.current = userId
  }, [userId])

  useEffect(() => {
    if (!roomId) return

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
      // What was pressed while offline is out of date by the time the line is back.
      maxEnqueuedMessages: 0,
      // After a restart everybody comes back, but not in the same second.
      minReconnectionDelay: 1000 + Math.random() * 3000,
    })
    const heartbeat = startHeartbeat(ws)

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
    // Do not wait for the next try when the internet comes back.
    const onOnline = () => {
      if (ws.readyState !== WebSocket.OPEN) ws.reconnect()
    }
    window.addEventListener('online', onOnline)
    let retry: number | undefined
    let knocks = 0

    ws.onmessage = (e: MessageEvent<string>) => {
      heartbeat.heard()
      if (e.data === PONG) return
      try {
        const raw = JSON.parse(e.data) as Record<string, unknown>
        if (raw.type === 'ERROR') {
          const code = typeof raw.code === 'string' ? raw.code : 'UNKNOWN'
          setPartyErrorCode(code)
          console.warn('[party]', raw)
          // Stay out until the player chooses to come back.
          if (REMOVED.includes(code)) ws.close()
          if (code === 'FULL') {
            ws.close()
            // Slower each time, and not all at once: a crowd at the door shares the day's requests with the players.
            window.clearTimeout(retry)
            const wait = Math.min(60_000, 12_000 * 2 ** knocks++)
            retry = window.setTimeout(() => ws.reconnect(), wait * (1 + Math.random() / 2))
          }
          return
        }
        if (raw.type === 'REACTION') {
          if (typeof raw.playerId === 'string' && isReaction(raw.reaction)) {
            showReaction(raw.playerId, raw.reaction)
          }
          return
        }
        if (raw.type === 'SEAT_CODE') {
          if (typeof raw.code === 'string' && typeof raw.expiresAt === 'number') {
            setSeatCode({ code: raw.code, expiresAt: raw.expiresAt })
          }
          return
        }
        if (raw.type === 'SEAT_CLAIMED') {
          setSeatClaim({ ok: true, name: String(raw.name ?? ''), avatar: String(raw.avatar ?? '') })
          return
        }
        if (raw.type === 'SEAT_CODE_INVALID') {
          setSeatClaim({ ok: false })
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
        noteServerProtocol(g.protocol)
        if (g.phase !== 'reveal') setRoundReceipt(null)
        // Refused sockets still receive table broadcasts; stay refused until seated.
        setPartyErrorCode((prev) =>
          WAITING.includes(prev ?? '') && g.viewerId !== me.current ? prev : REMOVED.includes(prev ?? '') ? prev : null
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

        const next: GameState = {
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
        }
        setGameState((prev) => shareSame(prev, next))
      } catch {
        /* ignore */
      }
    }

    return () => {
      heartbeat.stop()
      ws.onmessage = null
      ws.removeEventListener('open', onOpen)
      ws.removeEventListener('close', onClose)
      window.removeEventListener('online', onOnline)
      window.clearTimeout(retry)
      ws.close()
      socketRef.current = null
    }
  }, [roomId, who.visit])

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
    seatCode,
    seatClaim,
  }
}
