import { Server, type Connection } from 'partyserver'
import { BOT_ID_PREFIX, BOT_NAMES, MAX_BOTS, botClue, botGuess, botVote, type BotView } from './bots'
import { checkJoinPass } from './join-jwt'
import {
  signPairFeedback,
  signRoundResults,
  type RoundReceipt,
  type RoundResult,
} from './round-receipt'
import {
  categoryFor,
  DEFAULT_WORD_PACK_ID,
  drawPair,
  getWordPack,
  isValidPackId,
  pairKey,
  pairsAtLevel,
  WORD_LEVELS,
  type WordLevel,
} from './word-packs'
import { makeSeatCode, renameKey, SEAT_CODE_MS } from './seats'
import { OLDEST_CLIENT, PING, PONG, PROTOCOL, protocolOf } from './protocol'
import { makeReplay } from './replay-data'
import { newReplayId, replayStore, type ReplaysEnv } from './replays'
import { Wakeups } from './wakeups'
import { REFRESH_MS, REPORT_REASONS, TABLE_LANGUAGES, type PublicTable, type TableLanguage } from './table-list'
import { tableDirectory, type TablesEnv } from './tables'
import { reportServerError, type ErrorEnv } from './errors'
import { isOff } from './flags'
import { mayDo, readMessage } from './messages'
import { knownPicture, plainText } from './plain-text'
import { RoomLog, type LogEnv, type LogMemory } from './room-log'
import { FROM_HEADER, type RateLimiter } from './door'
import { newSteps, newTableCount, sendSteps, type CountEnv, type TableCount } from './table-count'
import { pairFailsProfanityFilter, SWAPPED_NAME, textFailsProfanityFilter } from './word-profanity'
import {
  clueTurnOrder,
  nextClueTurnId,
  nextRotatedHostId,
  normalizeWordPair,
  imposterCountFor,
  isCorrectGuess,
  WORD_MAX_LEN,
  pickImposters,
  pickTwist,
  pickClueMutator,
  scoreRound,
  totalPoints,
  clampWager,
  cleanDefence,
  compareStandings,
  DEFENCE_RETHINK_SECONDS,
  DEFENCE_SPEAK_SECONDS,
  DISCUSSION_SECONDS,
  FINAL_GUESS_SECONDS,
  MAX_VOTE_CALLS_PER_ROUND,
  MAX_VOTE_CHANGES,
  PHRASES,
  REACTION_WINDOW_MS,
  REACTIONS,
  REACTIONS_PER_WINDOW,
  PHRASES_ABOUT,
  type Phrase,
  spinWheel,
  WHEEL,
  type WheelId,
  MATCH_TARGETS,
  SERIES_ROUNDS,
  type Standing,
  dealSpecialRoles,
  RECOMMENDED_MIN_PLAYERS,
  redactSecretsForViewer,
  resolveVoteOutcome,
  validateClueText,
  VOTE_SKIP,
  type Category,
  type Twist,
  type ClueMutator,
  type RoundPoints,
  type Role,
  type NextRoundWords,
  PAIR_RATINGS,
  type PairRating,
} from './game-rules'

type Phase =
  | 'lobby'
  | 'clue_write'
  | 'clue_reveal'
  | 'discussion'
  | 'voting'
  | 'defence'
  | 'final_guess'
  | 'reveal'

const MAX_PHRASES_PER_PLAYER = 6
/** Suspicion marks kept for the replay, per round. */
const MAX_MARK_EVENTS = 60

interface RoomStats {
  roundsCompleted: number
  crewWins: number
  /** Wins a caught imposter stole with the final guess. Also counted in imposterWins. */
  steals: number
  imposterWins: number
}

interface GameSettings {
  writeSeconds: number
  maxClueRounds: number
  voteSeconds: number
  newWordPairEachClueCycle: boolean
  rotateHostEachRound: boolean
  /** One player at a time writes a clue, in a stable order. Default off. */
  strictTurnOrder: boolean
  /** Two imposters when the table is big enough. Default off. */
  twoImposters: boolean
  /** A caught imposter gets one timed guess at the crew word. Default on. */
  finalGuess: boolean
  /** Imposters are told a category instead of a decoy word. Default off. */
  categoryOnly: boolean
  /** Now and then nobody, or everybody, is the imposter. Default off. */
  chaosRounds: boolean
  roleDetective: boolean
  roleJester: boolean
  roleDecoy: boolean
  /** A random extra rule for every clue round. Default off. */
  clueMutators: boolean
  /** Let voters stake points they already have. Default off. */
  wagers: boolean
  /** Points that win the match; 0 is no limit. */
  matchTarget: number
  /** Scored rounds in a series; 0 is no series. Never set together with `matchTarget`. */
  seriesRounds: number
  /** Talk before each vote; 0 is off. */
  discussionSeconds: number
  /** Which pack pairs to draw, by their ratings. */
  wordLevel: WordLevel
  /** The leader in the votes may defend themself before votes lock. Default off. */
  defence: boolean
  /** Spin for a surprise rule between rounds. Default off. */
  wheel: boolean
}

type RevealReason =
  | 'wrong_accusation'
  | 'caught_imposter'
  | 'imposter_stole'
  | 'twist'
  | 'jester_won'
  /** Void rounds: no winner and no stats. */
  | 'imposter_left'
  | 'too_few_players'
  | null

/**
 * One entry in the per-round event log. Kept server-side only and released
 * in the `reveal` state as `roundTimeline`, so it can never leak clues,
 * votes or roles early. `seq` is the authoritative order.
 */
export interface RoundEvent {
  seq: number
  kind: 'phase' | 'clue' | 'suspect' | 'unsuspect' | 'call_vote' | 'vote' | 'timeout' | 'skip_return' | 'defence' | 'final_guess' | 'reveal'
  phase?: Phase
  playerId?: string
  targetId?: string
  clue?: string
  cycle?: number
  winner?: 'crew' | 'imposter'
  /** `reveal` only: the round was abandoned, nobody won. */
  voided?: boolean
  /** `reveal` only: neither side won. */
  special?: 'twist' | 'jester_won'
}

interface Player {
  id: string
  name: string
  avatar: string
  isImposter: boolean
  hasVoted: boolean
  votedFor: string | null
  eliminated: boolean
  /** Special role this round. Only its owner is told before reveal. */
  role: Role | null
  isBot?: boolean
  isSpectator: boolean
  /** Lobby only: ready for the next game. */
  ready?: boolean
  /** The host hides this player's clues, phrases and last words. */
  muted?: boolean
  /** Connection lost: when the seat is given up. Absent while connected. */
  awayUntil?: number
}

/** What a host did, shown to the whole table. */
interface ModEntry {
  id: number
  kind: 'host' | 'kick' | 'ban' | 'mute' | 'unmute'
  by: string
  name: string
}

interface Ban {
  id: string
  seatKey: string | null
  until: number
}

/** Everything needed to resume a round after the Durable Object restarts. Never sent to clients. */
interface RoomSnapshot {
  savedAt: number
  state: GameState
  privateClues: Record<string, string>
  seatKeys: [string, string][]
  voteCalls: [string, number][]
  roundStartPlayers: number
  normalRounds: number
  roundEvents: RoundEvent[]
  nextCustomPair: NextRoundWords | null
  receipts: [string, RoundReceipt][]
  usedPairs: string[]
  predictions: Record<string, string>
  tableCount?: TableCount
  log?: LogMemory
  botClues?: [string, string[]][]
  usedPasses?: [string, number][]
}

interface GameState {
  phase: Phase
  players: Record<string, Player>
  hostId: string
  word: string
  imposterWord: string
  /** Category-only rounds: what the imposters are told. Secret from the crew until reveal. */
  category: Category | null
  votes: Record<string, string>
  round: number
  winner: 'crew' | 'imposter' | null
  clueEndsAt: number | null
  stats: RoomStats
  hasCustomNextRound: boolean
  wordPackId: string
  gameSettings: GameSettings
  clueCycle: number
  revealedClues: Record<string, string>
  suspicion: Record<string, number>
  /** Who each player last put a mark on: accuser id to target id. */
  pointing: Record<string, string>
  revealReason: RevealReason
  /** Increments each time voting starts (skip return or call vote); clients can key UI. */
  voteSession: number
  voteEndsAt: number | null
  /** Strict turn order only: deterministic clue order for this cycle. */
  turnOrder: string[]
  /** Strict turn order only: whose clue turn it is (null when not applicable). */
  currentTurnId: string | null
  /** Name of the player whose exit voided the round (reveal only, else null). */
  departedName: string | null
  /** Imposters dealt this round. Public: the table knows how many to look for. */
  imposterCount: number
  /** Chaos round in play. Secret until reveal, so imposterCount stays the normal number. */
  twist: Twist | null
  /** Extra rule for this clue round. Public. */
  mutator: ClueMutator | null
  /** Match points by player. Kept while someone is away; cleared with the match. */
  scores: Record<string, number>
  /** What the round just played was worth. Empty until reveal. */
  roundPoints: Record<string, RoundPoints>
  /** Stakes on this vote. Others' stay secret until reveal. */
  wagers: Record<string, number>
  /** Filled when someone reaches the match target; ties share the win. */
  /** Deadline of the discussion or the defence, whichever is running. */
  talkEndsAt: number | null
  /** Discussion only: who talks when. Everyone gets an equal share of the time. */
  speakingOrder: string[]
  /** Quick phrases sent in this discussion, oldest first. */
  phrases: { playerId: string; phrase: Phrase; targetId?: string }[]
  /** Who stands accused in this vote's defence. */
  defendantId: string | null
  /** Null until the defendant has spoken; empty when they said nothing. */
  defenceText: string | null
  /** The pack this round's pair came from; null for the host's own words. */
  pairPackId: string | null
  /** At reveal: what each player thought of the pair. Never affects scores. */
  pairRatings: Record<string, PairRating>
  /** What the wheel chose for the next round. The host may respin it once. */
  wheelNext: { id: WheelId; respun: boolean } | null
  /** What the wheel changed in this round. */
  wheelNow: WheelId | null
  /** The room's own rules while a wheel round is on; null otherwise. */
  ownSettings: GameSettings | null
  /** The last accusation was a tie, settled at random. */
  voteTied: boolean
  matchWinners: Standing[]
  /** Scored rounds so far in this match. */
  roundsScored: number
  /** Per player this match: rounds won and good votes, for series tie-breaks. */
  tally: Record<string, { wins: number; votes: number }>
  /** Final table of the match before this one, for the lobby. */
  lastMatch: Standing[]
  /** Someone the detective knows is not an imposter. Sent only to the detective before reveal. */
  innocentId: string | null
  /** Who was voted out and is guessing. Public from final_guess on. */
  accusedId: string | null
  guessEndsAt: number | null
  /** The guess made this round; null text means time ran out. */
  finalGuess: { name: string; text: string | null } | null
  modLog: ModEntry[]
  /** While the host has paused: when that was. Deadlines are measured from here. */
  pausedAt: number | null
  /** The clock restarts by itself at this time. */
  pauseEndsAt: number | null
  /** Pause time spent this round. */
  pauseUsedMs: number
  /** The phase that already had its extra time. */
  extendedIn: string | null
  /** Players who dropped out of this round and lost their seat. */
  gone: { id: string; name: string }[]
  /** Picked at reveal, used from the next round. */
  nextPackId: string | null
  /** Invite links may show the host's name and how many are here. */
  invitePreview: boolean
  /** On the public list, in the language spoken there. Null is private. */
  publicTable: { language: TableLanguage } | null
  /** Reveal only: this round's shared replay, and who shared it. */
  replayLink: { id: string; by: string; expiresAt: number } | null
  /** Spectators' record of spotting the imposter, by player id, oldest first. */
  seers: Record<string, { name: string; right: number; total: number }>
}

const BOT_MIN_WAIT_MS = 1_500
const BOT_EXTRA_WAIT_MS = 3_500
const STORAGE_STATS = 'imposter:stats:v1'
const STORAGE_ROUND = 'imposter:round:v1'
const STORAGE_SNAPSHOT = 'imposter:snapshot:v1'
const STORAGE_BANS = 'imposter:bans:v1'

/** Same sentinel as `game-rules` / the client `VOTE_SKIP`. */

const DEFAULT_WRITE_SECONDS = 20
const DEFAULT_MAX_CLUE_ROUNDS = 5
const MIN_WRITE_SECONDS = 10
const MAX_WRITE_SECONDS = 120
const MIN_CLUE_ROUNDS = 1
const MAX_CLUE_ROUNDS = 20
const DEFAULT_VOTE_SECONDS = 90
const MIN_VOTE_SECONDS = 15
const MAX_VOTE_SECONDS = 180

/** Re-broadcast during clue_write so clients resync `clueEndsAt` after tab sleep / skew. */
const CLUE_RESYNC_MS = 25_000
const DISCONNECT_GRACE_MS = 45_000
/** An older snapshot belongs to a table that has gone home. */
const SNAPSHOT_MAX_AGE_MS = 5 * 60_000
/** After a restart, leave time to reconnect before a running deadline fires. */
const RESTORE_MIN_REMAINING_MS = 20_000
/** A ready player who does nothing for this long is away. */
const READY_IDLE_MS = 2 * 60_000
/** Players, bots and watchers together. Every change goes to everybody, so traffic grows with the square (docs/CAPACITY.md). */
export const MAX_SEATS = 20
/** Room for second tabs and people waiting, and an end to it for anybody opening sockets for fun. */
export const MAX_SOCKETS = 60
/** A table nobody touches costs as much as one being played, so it is closed. The code keeps working. */
export const QUIET_MS = 30 * 60_000
/** Moves closer together than this do not each write down a new end. */
const QUIET_SLACK_MS = 60_000

/** Written on each socket. */
type SocketNote = { userId?: string | null; address?: string | null }
/** Long enough for any game night, short enough that a reused room code is not haunted. */
const BAN_MS = 24 * 60 * 60_000
/** After this long with nobody here, the room deletes all it stored. Bans have ended by then. */
export const FORGET_MS = BAN_MS
/** Far above anybody playing, far below a script. */
const MESSAGES_PER_WINDOW = 120
/** Far past the point of being ignored: the connection is closed. */
const HANG_UP_AT = 600
/** Messages that make no sense before the connection is closed. */
const MAX_STRIKES = 20
const DENIALS_LOGGED = 5
const MESSAGE_WINDOW_MS = 10_000
/** The longest real message is a JOIN with a Discord token. */
const MAX_MESSAGE_LENGTH = 16_000
const MAX_BANS = 100
const MOD_LOG_SIZE = 20
const MAX_SEERS = 50
/** However often the host pauses, a round is held up by this much at most. */
const PAUSE_MS_PER_ROUND = 5 * 60_000
const EXTEND_MS = 30_000
/** Phases with a clock, and where it is kept. */
const CLOCKS = {
  clue_write: 'clueEndsAt',
  discussion: 'talkEndsAt',
  voting: 'voteEndsAt',
  defence: 'talkEndsAt',
  final_guess: 'guessEndsAt',
} as const
/** The defence and the final guess are short on purpose. */
const EXTENDABLE: Phase[] = ['clue_write', 'discussion', 'voting']
/** Moves that wait while the table is paused. */
const PLAY_MOVES = new Set([
  'SUBMIT_CLUE',
  'CALL_VOTE',
  'CAST_VOTE',
  'CLEAR_VOTE',
  'SAY',
  'REACT',
  'DEFEND',
  'SUBMIT_GUESS',
])
/** From the final guess on, the table knows who was caught. */
const PREDICT_PHASES: Phase[] = ['clue_write', 'clue_reveal', 'discussion', 'voting', 'defence']
const SEAT_KEY_RE = /^[A-Za-z0-9_-]{16,128}$/

function defaultStats(): RoomStats {
  return { roundsCompleted: 0, crewWins: 0, imposterWins: 0, steals: 0 }
}

const BOOLEAN_SETTINGS = [
  'newWordPairEachClueCycle',
  'rotateHostEachRound',
  'strictTurnOrder',
  'twoImposters',
  'finalGuess',
  'categoryOnly',
  'chaosRounds',
  'roleDetective',
  'roleJester',
  'roleDecoy',
  'clueMutators',
  'wagers',
  'defence',
  'wheel',
] as const satisfies readonly (keyof GameSettings)[]

function defaultGameSettings(): GameSettings {
  return {
    writeSeconds: DEFAULT_WRITE_SECONDS,
    maxClueRounds: DEFAULT_MAX_CLUE_ROUNDS,
    voteSeconds: DEFAULT_VOTE_SECONDS,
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
  }
}

/** Shorter secrets are ignored (the database applies the same rule). */
function roundResultSecret(env: PartyEnv): string | null {
  const s = env.ROUND_RESULT_SECRET?.trim() ?? ''
  return s.length >= 32 ? s : null
}

export type PartyEnv = TablesEnv & ReplaysEnv & CountEnv & ErrorEnv & LogEnv & {
  /** Durable Object binding. Kebab-case `main` is the PartySocket party name. */
  Main: DurableObjectNamespace<ImposterRoom>
  JOIN_VERIFY?: string
  JOIN_JWT_REQUIRED?: string
  JOIN_JWT_SECRET?: string
  /** The key before the current one, while a change is under way. */
  JOIN_JWT_SECRET_OLD?: string
  /** With JOIN_VERIFY: only sign-ins made for this Discord app count. */
  DISCORD_CLIENT_ID?: string
  /** Signs round results for the cloud history; must match Supabase Vault `round_result_secret`. */
  ROUND_RESULT_SECRET?: string
  /** Cloudflare's rate limiter for the front door (`server/src/door.ts`). */
  Door?: RateLimiter
  JOIN_RATE_LIMIT?: string
  JOIN_RATE_WINDOW_MS?: string
  JOIN_MAX_PER_CONN?: string
  JOIN_MAX_PER_USER?: string
  WORD_PROFANITY_FILTER?: string
  CLUE_STRICT_WORD?: string
  ALLOWED_WEB_ORIGINS?: string
  ALLOW_DISCORD_ACTIVITY_ORIGINS?: string
}

function joinVerifyEnabled(env: PartyEnv): boolean {
  const v = env.JOIN_VERIFY
  return v === 'true' || v === '1'
}

function joinJwtRequired(env: PartyEnv): boolean {
  const v = env.JOIN_JWT_REQUIRED
  return v === 'true' || v === '1'
}

function joinJwtSecret(env: PartyEnv): string | null {
  const s = env.JOIN_JWT_SECRET
  return typeof s === 'string' && s.length > 0 ? s : null
}

function joinRateLimitEnabled(env: PartyEnv): boolean {
  const v = env.JOIN_RATE_LIMIT
  return !(v === 'false' || v === '0')
}

function joinRateWindowMs(env: PartyEnv): number {
  const n = parseInt(String(env.JOIN_RATE_WINDOW_MS ?? ''), 10)
  if (Number.isFinite(n) && n >= 1000 && n <= 120_000) return n
  return 15_000
}

function joinRateMaxPerConn(env: PartyEnv): number {
  const n = parseInt(String(env.JOIN_MAX_PER_CONN ?? ''), 10)
  if (Number.isFinite(n) && n >= 1 && n <= 200) return n
  return 20
}

function joinRateMaxPerUser(env: PartyEnv): number {
  const n = parseInt(String(env.JOIN_MAX_PER_USER ?? ''), 10)
  if (Number.isFinite(n) && n >= 1 && n <= 200) return n
  return 12
}

function profanityFilterEnabled(env: PartyEnv): boolean {
  const v = env.WORD_PROFANITY_FILTER
  return v === 'true' || v === '1'
}

/** When true (default), clues must be one run of Unicode letters only (no digits, hyphens, punctuation). Set `CLUE_STRICT_WORD=false` for legacy lenient clues. */
function strictClueWordEnabled(env: PartyEnv): boolean {
  const v = env.CLUE_STRICT_WORD
  if (v === 'false' || v === '0') return false
  return true
}

async function verifyDiscordUserId(
  accessToken: string,
  expectedUserId: string,
  /** A sign-in made for another app is refused: its owner could use it to pose as that person here. */
  clientId: string | undefined
): Promise<boolean> {
  try {
    const res = await fetch('https://discord.com/api/v10/oauth2/@me', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return false
    const me = (await res.json()) as { application?: { id?: string }; user?: { id?: string } }
    return me.user?.id === expectedUserId && Boolean(clientId) && me.application?.id === clientId
  } catch {
    return false
  }
}


export class ImposterRoom extends Server<PartyEnv> {
  /**
   * With no clock running (the lobby, between clue rounds, the result) the room sleeps after 10 quiet seconds,
   * and a sleeping room costs nothing. Sockets stay open. A pending `later()` keeps it awake, so clocks stay exact.
   * It wakes with nothing but its snapshot and what `seat()` wrote on each socket: see `onStart`. docs/CAPACITY.md
   */
  static options = { hibernate: true }

  state: GameState
  private readonly connToUser = new Map<string, string>()
  /** Sliding-window JOIN counts (mitigate scripted / repeater floods). */
  private readonly joinRateByConn = new Map<string, number[]>()
  private readonly joinRateByUser = new Map<string, number[]>()
  private clueTimer: ReturnType<typeof setTimeout> | null = null
  private clueResync: ReturnType<typeof setInterval> | null = null
  private voteEndTimer: ReturnType<typeof setTimeout> | null = null
  private guessTimer: ReturnType<typeof setTimeout> | null = null
  private nextCustomPair: NextRoundWords | null = null
  private readonly disconnectGrace = new Map<string, ReturnType<typeof setTimeout>>()
  /** Server-only during clue_write; copied to `revealedClues` on reveal. */
  private privateClues: Record<string, string> = {}
  /**
   * Seat owner secrets by player id. Player ids are public to the table, so an id
   * alone must not be enough to take a seat. Never serialised or logged.
   */
  private readonly seatKeys = new Map<string, string>()
  private readonly voteCalls = new Map<string, number>()
  private roundStartPlayers = 0
  /** Rounds dealt since the last twist. */
  private normalRounds = 0
  private readonly botTimers = new Map<string, ReturnType<typeof setTimeout>>()
  /** Clues each bot already gave this round, so it does not repeat itself. */
  private readonly botClues = new Map<string, string[]>()
  /** Signed result per player id for the round on the reveal screen. */
  private receipts = new Map<string, RoundReceipt>()
  /** Pack pairs this room has played, oldest first. Holds the current words: never send it. */
  private usedPairs: string[] = []
  /** Last snapshot body written, to skip writes when nothing changed. */
  private lastSnapshot = ''
  /** Per-round event log; only serialised in the reveal phase. */
  private roundEvents: RoundEvent[] = []
  /** Changed minds during this defence, per player. */
  private voteChanges = new Map<string, number>()
  private pauseTimer: ReturnType<typeof setTimeout> | null = null
  /** Each spectator's suspect. Only they see it until reveal. */
  private predictions: Record<string, string> = {}
  /** Banned players. Never sent to anyone. */
  private bans: Ban[] = []
  /** How far this table has got, for anonymous daily totals. */
  private tableCount: TableCount = newTableCount()
  /** Network address per socket, only while it is open. Never in room state. */
  private addresses = new Map<string, string>()
  private messageCounts = new Map<string, { since: number; count: number }>()
  private readonly readyTimers = new Map<string, ReturnType<typeof setTimeout>>()
  /** Codes that move a seat to another device. One per player, used once, never saved. */
  private readonly seatCodes = new Map<string, { userId: string; expiresAt: number }>()

  private readonly wakeups: Wakeups

  /** What happened here, for finding faults. Nothing private goes in. */
  private readonly log: RoomLog

  private logEvent(event: Omit<RoundEvent, 'seq'>) {
    this.roundEvents.push({ seq: (this.roundEvents.at(-1)?.seq ?? 0) + 1, ...event })
  }

  constructor(ctx: DurableObjectState, env: PartyEnv) {
    super(ctx, env)
    this.log = new RoomLog(env)
    this.wakeups = new Wakeups(ctx.storage)
    // Cloudflare answers for us, so a ping does not wake the room.
    if (typeof WebSocketRequestResponsePair !== 'undefined') ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG))
    this.state = this.defaultState()
  }

  async onStart() {
    try {
      const statsRaw = await this.ctx.storage.get<string>(STORAGE_STATS)
      if (statsRaw) {
        const parsed = JSON.parse(statsRaw) as Partial<RoomStats>
        this.state.stats = { ...defaultStats(), ...parsed }
      }
      const roundRaw = await this.ctx.storage.get<string>(STORAGE_ROUND)
      if (roundRaw) {
        const r = parseInt(roundRaw, 10)
        if (!Number.isNaN(r) && r >= 1) this.state.round = r
      }
      const bansRaw = await this.ctx.storage.get<string>(STORAGE_BANS)
      if (bansRaw) this.bans = JSON.parse(bansRaw) as Ban[]
      await this.wakeups.load()
    } catch {
      /* ignore corrupt storage */
    }
    // Sockets that stayed open while the room slept, or while it got new code.
    let open = 0
    for (const conn of this.getConnections()) {
      open += 1
      const { userId, address } = (conn.state ?? {}) as SocketNote
      if (userId) this.connToUser.set(conn.id, userId)
      if (address) this.addresses.set(conn.id, address)
    }
    try {
      const raw = await this.ctx.storage.get<string>(STORAGE_SNAPSHOT)
      if (raw) this.restoreSnapshot(JSON.parse(raw) as RoomSnapshot, open > 0)
      if (open > 0) {
        // Everybody already has this state and the public list has this table, so neither is told again.
        this.lastSnapshot = JSON.stringify(this.snapshotBody())
        const table = this.wakeups.has('list') ? this.listing() : null
        this.listed = table ? JSON.stringify(table) : ''
      }
    } catch {
      /* A damaged snapshot must not stop the room from opening. */
      const { stats, round } = this.state
      this.state = { ...this.defaultState(), stats, round }
    }
  }

  private snapshotBody(): Omit<RoomSnapshot, 'savedAt'> {
    return {
      state: this.state,
      privateClues: this.privateClues,
      seatKeys: [...this.seatKeys],
      voteCalls: [...this.voteCalls],
      roundStartPlayers: this.roundStartPlayers,
      normalRounds: this.normalRounds,
      roundEvents: this.roundEvents,
      nextCustomPair: this.nextCustomPair,
      receipts: [...this.receipts],
      usedPairs: this.usedPairs,
      predictions: this.predictions,
      tableCount: this.tableCount,
      log: this.log.memory(),
      botClues: [...this.botClues],
      usedPasses: [...this.usedPasses],
    }
  }

  private saveSnapshot() {
    const body = this.snapshotBody()
    const json = JSON.stringify(body)
    if (json === this.lastSnapshot) return
    this.lastSnapshot = json
    this.ctx.storage
      .put(STORAGE_SNAPSHOT, JSON.stringify({ savedAt: Date.now(), ...body }))
      .catch(() => {
        /* storage failures should not crash the room; retry on the next change */
        this.lastSnapshot = ''
      })
  }

  private restoreSnapshot(snap: RoomSnapshot, stillOpen: boolean) {
    const now = Date.now()
    const { stats, round } = this.state
    const players = snap.state?.players
    if (!players || typeof players !== 'object' || Object.keys(players).length === 0) return
    // Phase deadlines can outlast the last save, so age counts from whichever is later.
    const lastActive = Math.max(
      snap.savedAt,
      snap.state.clueEndsAt ?? 0,
      snap.state.voteEndsAt ?? 0,
      snap.state.guessEndsAt ?? 0,
      snap.state.talkEndsAt ?? 0,
      snap.state.pauseEndsAt ?? 0
    )
    if (!stillOpen && !(now - lastActive <= SNAPSHOT_MAX_AGE_MS)) return

    const defaults = this.defaultState()
    this.state = {
      ...defaults,
      ...snap.state,
      gameSettings: { ...defaults.gameSettings, ...snap.state.gameSettings },
      stats,
      round: Math.max(round, snap.state.round),
    }
    this.privateClues = snap.privateClues ?? {}
    for (const [id, key] of snap.seatKeys ?? []) this.seatKeys.set(id, key)
    for (const [id, calls] of snap.voteCalls ?? []) this.voteCalls.set(id, calls)
    this.roundStartPlayers = snap.roundStartPlayers ?? 0
    this.normalRounds = snap.normalRounds ?? 0
    this.roundEvents = snap.roundEvents ?? []
    this.nextCustomPair = snap.nextCustomPair ?? null
    this.receipts = new Map(snap.receipts ?? [])
    this.usedPairs = snap.usedPairs ?? []
    this.predictions = snap.predictions ?? {}
    this.tableCount = snap.tableCount ?? newTableCount()
    for (const [id, clues] of snap.botClues ?? []) this.botClues.set(id, clues)
    for (const [id, until] of snap.usedPasses ?? []) this.usedPasses.set(id, until)
    this.log.restore(snap.log, this.state.phase, stillOpen)

    // Whoever lost their socket gets the normal grace to return.
    const here = new Set(this.connToUser.values())
    for (const p of Object.values(this.state.players)) {
      if (here.has(p.id)) {
        if (p.ready) this.watchReady(p.id)
        continue
      }
      p.ready = false
      if (!p.isBot) this.scheduleDisconnectGrace(p.id)
    }
    this.endPause()
    const atLeast = now + RESTORE_MIN_REMAINING_MS
    if (this.state.phase === 'clue_write') {
      this.state.clueEndsAt = Math.max(this.state.clueEndsAt ?? 0, atLeast)
    } else if (this.state.phase === 'voting') {
      this.state.voteEndsAt = Math.max(this.state.voteEndsAt ?? 0, atLeast)
    } else if (this.state.phase === 'final_guess') {
      this.state.guessEndsAt = Math.max(this.state.guessEndsAt ?? 0, atLeast)
    } else if (this.state.phase === 'discussion' || this.state.phase === 'defence') {
      this.state.talkEndsAt = Math.max(this.state.talkEndsAt ?? 0, atLeast)
    }
    this.runClock()
    this.planBots()
    // A room only sleeps without a clock, so this was new code or a crash, and the clock just moved.
    if (stillOpen && this.clockField()) this.broadcast()
  }

  /** Ties a socket to a player, and writes it on the socket, which remembers while the room sleeps. */
  private seat(conn: Connection, userId: string | null) {
    if (userId) this.connToUser.set(conn.id, userId)
    else this.connToUser.delete(conn.id)
    conn.setState({ userId, address: this.addresses.get(conn.id) ?? null } satisfies SocketNote)
  }

  /** Start the timer for whatever deadline this phase has. */
  private runClock() {
    const { phase } = this.state
    if (phase === 'clue_write') this.scheduleClueEnd()
    else if (phase === 'voting') this.scheduleVoteEnd()
    else if (phase === 'final_guess') this.scheduleGuessEnd()
    else if (phase === 'discussion' || phase === 'defence') this.scheduleTalkEnd()
  }

  private clockField() {
    const { phase } = this.state
    return Object.hasOwn(CLOCKS, phase) ? CLOCKS[phase as keyof typeof CLOCKS] : null
  }

  private pause() {
    const field = this.clockField()
    const left = PAUSE_MS_PER_ROUND - this.state.pauseUsedMs
    if (!field || this.state.pausedAt !== null || !this.state[field] || left <= 0) return
    this.state.pausedAt = Date.now()
    this.state.pauseEndsAt = this.state.pausedAt + left
    this.clearClueScheduling()
    this.clearVoteScheduling()
    if (this.guessTimer) clearTimeout(this.guessTimer)
    this.guessTimer = null
    // Nobody loses their seat while the table waits.
    for (const timer of this.disconnectGrace.values()) clearTimeout(timer)
    this.disconnectGrace.clear()
    this.pauseTimer = this.later(() => this.resume(), left)
    this.broadcast()
  }

  /** Move the deadline on by the time spent paused. Starts no timers. */
  private endPause(): boolean {
    if (this.pauseTimer) clearTimeout(this.pauseTimer)
    this.pauseTimer = null
    const { pausedAt } = this.state
    if (pausedAt === null) return false
    const spent = Date.now() - pausedAt
    const field = this.clockField()
    if (field && this.state[field]) this.state[field] += spent
    this.state.pauseUsedMs += spent
    this.state.pausedAt = null
    this.state.pauseEndsAt = null
    return true
  }

  private resume() {
    if (!this.endPause()) return
    this.runClock()
    this.restartGrace()
    this.broadcast()
  }

  /** Seats held during a pause get their full countdown now. */
  private restartGrace() {
    for (const p of Object.values(this.state.players)) {
      if (p.awayUntil) this.scheduleDisconnectGrace(p.id)
    }
  }

  /** Names this spell of this phase, so each gets extra time once. */
  private clockKey() {
    const { round, phase, clueCycle, voteSession } = this.state
    return [round, phase, clueCycle, voteSession].join('|')
  }

  private canExtend() {
    const field = this.clockField()
    return (
      field !== null &&
      EXTENDABLE.includes(this.state.phase) &&
      this.state[field] !== null &&
      this.state.extendedIn !== this.clockKey()
    )
  }

  private extendClock() {
    const field = this.clockField()
    if (!field || !this.canExtend()) return
    this.state[field] = (this.state[field] ?? Date.now()) + EXTEND_MS
    this.state.extendedIn = this.clockKey()
    if (this.state.pausedAt === null) this.runClock()
    this.broadcast()
  }

  /** What an invite link may show before joining. */
  onRequest(request: Request): Response {
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 })
    const people = Object.values(this.state.players).filter((p) => !p.isBot)
    const open = people.length > 0
    const body =
      open && this.state.invitePreview
        ? {
            open,
            players: people.length,
            host: this.state.players[this.state.hostId]?.name ?? null,
            playing: this.state.phase !== 'lobby',
          }
        : { open }
    return Response.json(body, { headers: { 'Cache-Control': 'no-store' } })
  }

  private userForConn(sender: Connection): string | undefined {
    return this.connToUser.get(sender.id)
  }

  /** Returns false if this JOIN should be rejected (rate limited). */
  private allowJoinAttempt(sender: Connection, userId: string): boolean {
    if (!joinRateLimitEnabled(this.env)) return true
    const env = this.env
    const windowMs = joinRateWindowMs(env)
    const maxConn = joinRateMaxPerConn(env)
    const maxUser = joinRateMaxPerUser(env)
    const now = Date.now()
    const prune = (arr: number[]) => arr.filter((t) => now - t < windowMs)

    let connArr = prune(this.joinRateByConn.get(sender.id) ?? [])
    let userArr = prune(this.joinRateByUser.get(userId) ?? [])

    if (connArr.length >= maxConn || userArr.length >= maxUser) {
      this.joinRateByConn.set(sender.id, connArr)
      this.joinRateByUser.set(userId, userArr)
      return false
    }

    connArr = [...connArr, now]
    userArr = [...userArr, now]
    this.joinRateByConn.set(sender.id, connArr)
    this.joinRateByUser.set(userId, userArr)
    // Ids that were turned away leave no seat to clean up after.
    if (this.joinRateByUser.size > MAX_SOCKETS) {
      for (const [id, times] of this.joinRateByUser) if (prune(times).length === 0) this.joinRateByUser.delete(id)
    }
    return true
  }

  defaultState(): GameState {
    return {
      phase: 'lobby',
      players: {},
      hostId: '',
      word: '',
      imposterWord: '',
      category: null,
      votes: {},
      round: 1,
      winner: null,
      clueEndsAt: null,
      stats: defaultStats(),
      hasCustomNextRound: false,
      wordPackId: DEFAULT_WORD_PACK_ID,
      gameSettings: defaultGameSettings(),
      clueCycle: 1,
      revealedClues: {},
      suspicion: {},
      pointing: {},
      revealReason: null,
      voteSession: 0,
      voteEndsAt: null,
      turnOrder: [],
      currentTurnId: null,
      departedName: null,
      imposterCount: 1,
      twist: null,
      mutator: null,
      scores: {},
      roundPoints: {},
      wagers: {},
      talkEndsAt: null,
      speakingOrder: [],
      phrases: [],
      defendantId: null,
      defenceText: null,
      voteTied: false,
      pairPackId: null,
      pairRatings: {},
      wheelNext: null,
      wheelNow: null,
      ownSettings: null,
      matchWinners: [],
      roundsScored: 0,
      tally: {},
      lastMatch: [],
      innocentId: null,
      accusedId: null,
      guessEndsAt: null,
      finalGuess: null,
      modLog: [],
      pausedAt: null,
      pauseEndsAt: null,
      pauseUsedMs: 0,
      extendedIn: null,
      gone: [],
      nextPackId: null,
      invitePreview: true,
      publicTable: null,
      replayLink: null,
      seers: {},
    }
  }

  private clearVoteScheduling() {
    if (this.voteEndTimer) {
      clearTimeout(this.voteEndTimer)
      this.voteEndTimer = null
    }
  }

  private clearClueScheduling() {
    if (this.clueTimer) {
      clearTimeout(this.clueTimer)
      this.clueTimer = null
    }
    if (this.clueResync) {
      clearInterval(this.clueResync)
      this.clueResync = null
    }
  }

  /**
   * Enter clue_write (game start, next cycle, or skip-vote return).
   * Strict turn order: build the deterministic order, first player is up,
   * and `clueEndsAt` is that player's per-turn deadline (writeSeconds).
   * Otherwise everyone writes at once against one shared deadline, as before.
   */
  private enterClueWrite() {
    this.privateClues = {}
    this.state.revealedClues = {}
    this.state.phase = 'clue_write'
    this.state.mutator = this.state.gameSettings.clueMutators && !isOff(this.env, 'special_modes')
      ? pickClueMutator(this.state.mutator ?? null)
      : null
    if (this.state.gameSettings.strictTurnOrder) {
      this.state.turnOrder = clueTurnOrder(this.state.players)
      this.state.currentTurnId = nextClueTurnId(
        this.state.turnOrder,
        this.privateClues,
        this.state.players
      )
    } else {
      this.state.turnOrder = []
      this.state.currentTurnId = null
    }
    this.state.clueEndsAt = Date.now() + this.state.gameSettings.writeSeconds * 1000
    this.logEvent({ kind: 'phase', phase: 'clue_write', cycle: this.state.clueCycle })
    this.scheduleClueEnd()
  }

  /**
   * Strict turn order: move to the next player who owes a clue, resetting
   * the per-turn deadline. Finishes the phase when nobody is left.
   * Spectators and removed (past-grace) players are skipped by
   * `nextClueTurnId`; a disconnected player still inside the 45s grace
   * keeps their turn until the per-turn timer records a skipped clue, so
   * reconnecting inside grace returns them to exactly their place.
   */
  /** Returns an error code when the clue is not accepted. */
  private submitClue(uid: string, text: string): string | null {
    if (this.state.phase !== 'clue_write') return null
    const player = this.state.players[uid]
    if (!player || player.isSpectator) return null
    const validated = validateClueText(text, strictClueWordEnabled(this.env), this.state.mutator)
    if ('err' in validated) return validated.err
    const clue = validated.ok
    if (this.blocksRudeWords() && textFailsProfanityFilter(clue)) return 'CLUE_PROFANITY'
    const { strictTurnOrder } = this.state.gameSettings
    if (strictTurnOrder && this.state.currentTurnId !== uid) return 'NOT_YOUR_TURN'
    this.privateClues[uid] = clue
    if (strictTurnOrder) {
      this.advanceClueTurn()
    } else {
      this.tryEarlyClueReveal()
      this.broadcast()
    }
    return null
  }

  private addBot() {
    const bots = Object.values(this.state.players).filter((p) => p.isBot)
    if (bots.length >= MAX_BOTS || Object.keys(this.state.players).length >= MAX_SEATS) return
    const n = BOT_NAMES.findIndex((_, i) => !this.state.players[BOT_ID_PREFIX + i])
    const id = BOT_ID_PREFIX + n
    this.state.players[id] = {
      id,
      name: BOT_NAMES[n]!,
      avatar: '',
      isImposter: false,
      hasVoted: false,
      votedFor: null,
      eliminated: false,
      role: null,
      isSpectator: false,
      isBot: true,
    }
    this.broadcast()
  }

  /** Rounds with bots are practice and never reach a player's history. */
  private isPractice(): boolean {
    return Object.values(this.state.players).some((p) => p.isBot)
  }

  private botMustAct(id: string): boolean {
    const { phase, players, accusedId, currentTurnId, defendantId, defenceText, gameSettings } =
      this.state
    const bot = players[id]
    if (!bot?.isBot || bot.isSpectator || this.state.pausedAt !== null) return false
    if (phase === 'voting') return !bot.hasVoted
    if (phase === 'defence') return defendantId === id && defenceText === null
    if (phase === 'final_guess') return accusedId === id
    if (phase !== 'clue_write' || this.privateClues[id] !== undefined) return false
    return !gameSettings.strictTurnOrder || currentTurnId === id
  }

  /** Give every bot that owes a move a short, human-looking pause before it. */
  private planBots() {
    for (const id of Object.keys(this.state.players)) {
      if (this.botTimers.has(id) || !this.botMustAct(id)) continue
      const wait = BOT_MIN_WAIT_MS + Math.random() * BOT_EXTRA_WAIT_MS
      this.botTimers.set(
        id,
        this.later(() => {
          this.botTimers.delete(id)
          this.playBot(id)
        }, wait)
      )
    }
  }

  private playBot(id: string) {
    if (!this.botMustAct(id)) return
    // Exactly what a person in this seat would be sent, so a bot cannot know more.
    const view = JSON.parse(JSON.stringify(this.serializeForViewer(id))) as BotView
    if (this.state.phase === 'clue_write') {
      const used = this.botClues.get(id) ?? []
      const clue = botClue(view, used)
      this.botClues.set(id, [...used, clue])
      this.submitClue(id, clue)
    } else if (this.state.phase === 'voting') {
      const { targetId, wager } = botVote(view)
      this.handleVote(id, targetId, wager)
    } else if (this.state.phase === 'defence') {
      // Bots have nothing to say for themselves.
      this.handleDefence(id, '')
    } else this.handleGuess(id, botGuess(view))
  }

  private advanceClueTurn() {
    const next = nextClueTurnId(this.state.turnOrder, this.privateClues, this.state.players)
    this.state.currentTurnId = next
    if (next === null) {
      this.finishClueWritePhase()
      void this.persistMeta()
      this.broadcast()
      return
    }
    this.state.clueEndsAt = Date.now() + this.state.gameSettings.writeSeconds * 1000
    this.scheduleClueEnd()
    this.broadcast()
  }

  private scheduleClueEnd() {
    this.clearClueScheduling()
    const ends = this.state.clueEndsAt
    if (!ends || this.state.phase !== 'clue_write') return
    const ms = ends - Date.now()
    if (ms <= 0) {
      this.onClueDeadline()
      return
    }
    this.clueTimer = this.later(() => {
      this.clueTimer = null
      if (this.clueResync) {
        clearInterval(this.clueResync)
        this.clueResync = null
      }
      if (this.state.phase === 'clue_write') {
        this.onClueDeadline()
      }
    }, ms)

    this.clueResync = setInterval(() => {
      if (this.state.phase !== 'clue_write') {
        if (this.clueResync) {
          clearInterval(this.clueResync)
          this.clueResync = null
        }
        return
      }
      this.broadcast()
    }, CLUE_RESYNC_MS)
  }

  /** Clue deadline hit: strict mode skips the current player's clue; else reveal. */
  private onClueDeadline() {
    if (this.state.gameSettings.strictTurnOrder && this.state.currentTurnId) {
      const skippedId = this.state.currentTurnId
      if (this.privateClues[skippedId] === undefined) {
        this.privateClues[skippedId] = ''
      }
      this.logEvent({
        kind: 'timeout',
        phase: 'clue_write',
        playerId: skippedId,
        cycle: this.state.clueCycle,
      })
      this.advanceClueTurn()
      return
    }
    this.finishClueWritePhase('timeout')
    void this.persistMeta()
    this.broadcast()
  }

  /** Merge private clues into broadcast state and open reveal phase. */
  private finishClueWritePhase(reason: 'submitted' | 'timeout' | 'vote_called' = 'submitted') {
    this.clearClueScheduling()
    if (reason === 'timeout') {
      this.logEvent({ kind: 'timeout', phase: 'clue_write', cycle: this.state.clueCycle })
    }
    const revealed: Record<string, string> = {}
    for (const p of Object.values(this.state.players)) {
      if (p.isSpectator) continue
      const v = p.muted ? '' : this.privateClues[p.id]
      revealed[p.id] = v !== undefined ? v : ''
      this.logEvent({
        kind: 'clue',
        playerId: p.id,
        clue: revealed[p.id],
        cycle: this.state.clueCycle,
      })
    }
    this.state.revealedClues = revealed
    this.state.clueEndsAt = null
    this.state.currentTurnId = null
    // A called vote goes straight on to voting; the clues travel with it.
    if (reason === 'vote_called') return
    this.state.phase = 'clue_reveal'
    this.logEvent({ kind: 'phase', phase: 'clue_reveal', cycle: this.state.clueCycle })
  }

  private scheduleVoteEnd() {
    if (this.voteEndTimer) {
      clearTimeout(this.voteEndTimer)
      this.voteEndTimer = null
    }
    const ends = this.state.voteEndsAt
    if (!ends || this.state.phase !== 'voting') return
    const ms = ends - Date.now()
    if (ms <= 0) {
      this.applyVoteDeadline()
      return
    }
    this.voteEndTimer = this.later(() => {
      this.voteEndTimer = null
      this.applyVoteDeadline()
    }, ms)
  }

  /** Auto–skip vote for anyone who has not voted when the deadline hits. */
  private applyVoteDeadline() {
    if (this.state.phase !== 'voting') return
    this.logEvent({ kind: 'timeout', phase: 'voting', cycle: this.state.clueCycle })
    const voters = Object.values(this.state.players).filter((p) => !p.isSpectator)
    for (const p of voters) {
      if (!p.hasVoted) {
        this.state.votes[p.id] = VOTE_SKIP
        p.hasVoted = true
        p.votedFor = VOTE_SKIP
        this.logEvent({ kind: 'vote', playerId: p.id, targetId: VOTE_SKIP })
      }
    }
    this.state.voteEndsAt = null
    this.clearVoteScheduling()
    this.tryCompleteVotingIfReady()
  }

  /** Every way to a vote comes through here: talk first when the room wants to. */
  private moveToVote() {
    const { discussionSeconds } = this.state.gameSettings
    if (!(discussionSeconds > 0)) {
      this.startVotingPhase()
      return
    }
    this.clearClueScheduling()
    this.clearVoteScheduling()
    this.clearTalk()
    const ids = Object.values(this.state.players)
      .filter((p) => !p.isSpectator)
      .map((p) => p.id)
      .sort()
    const first = Math.floor(Math.random() * ids.length)
    this.state.speakingOrder = [...ids.slice(first), ...ids.slice(0, first)]
    this.state.currentTurnId = null
    this.state.phase = 'discussion'
    this.state.talkEndsAt = Date.now() + discussionSeconds * 1000
    this.logEvent({ kind: 'phase', phase: 'discussion', cycle: this.state.clueCycle })
    this.scheduleTalkEnd()
    this.broadcast()
  }

  /** Marks can be pressed without end, so the timeline keeps only so many of them. */
  private logMark(kind: 'suspect' | 'unsuspect', playerId: string, targetId: string) {
    const marks = this.roundEvents.filter((e) => e.kind === 'suspect' || e.kind === 'unsuspect').length
    if (marks < MAX_MARK_EVENTS) this.logEvent({ kind, playerId, targetId })
  }

  private sharingReplay = false

  /** Anybody who played may share the round. The whole table is shown that it is public. */
  private async shareReplay(userId: string | undefined) {
    const { round } = this.state
    const sharer = this.state.players[userId ?? '']
    if (this.state.phase !== 'reveal' || !sharer || sharer.isSpectator) return
    if (this.state.replayLink || this.sharingReplay || this.roundEvents.length === 0) return
    const id = newReplayId()
    const store = replayStore(this.env, id)
    if (!store) return
    this.sharingReplay = true
    try {
      const expiresAt = await store.save(makeReplay(this.state, this.roundEvents, VOTE_SKIP))
      // The table moved on while it was saving: nobody has the link, so drop it.
      if (this.state.phase !== 'reveal' || this.state.round !== round) await store.remove()
      else {
        this.state.replayLink = { id, by: sharer.id, expiresAt }
        this.broadcast()
      }
    } catch {
      /* not shared; they can press again */
    } finally {
      this.sharingReplay = false
    }
  }

  private async unshareReplay(userId: string | undefined) {
    const link = this.state.replayLink
    if (!link || !userId || (userId !== link.by && userId !== this.state.hostId)) return
    try {
      await replayStore(this.env, link.id)?.remove()
    } catch {
      return
    }
    if (this.state.replayLink?.id === link.id) this.state.replayLink = null
    this.broadcast()
  }

  /** When each player last reacted. Never saved: a reaction is gone once it is seen. */
  private readonly reactedAt = new Map<string, number[]>()

  /** Passed straight on to the table. Only where the clues are already face up, or no round is on. */
  private handleReaction(userId: string | undefined, reaction: unknown) {
    const { phase, players } = this.state
    const player = players[userId ?? '']
    if (!player || player.muted || (player.isSpectator && phase !== 'lobby')) return
    if (phase !== 'lobby' && phase !== 'clue_reveal' && phase !== 'discussion') return
    if (!(REACTIONS as readonly unknown[]).includes(reaction)) return
    const now = Date.now()
    const recent = (this.reactedAt.get(player.id) ?? []).filter((at) => now - at < REACTION_WINDOW_MS)
    if (recent.length >= REACTIONS_PER_WINDOW) return
    this.reactedAt.set(player.id, [...recent, now])
    const line = JSON.stringify({ type: 'REACTION', playerId: player.id, reaction })
    for (const conn of this.getConnections()) if (this.connToUser.has(conn.id)) conn.send(line)
  }

  private handlePhrase(userId: string | undefined, phrase: unknown, targetId: unknown) {
    const { phase, players, phrases } = this.state
    const speaker = players[userId ?? '']
    if (phase !== 'discussion' || !speaker || speaker.isSpectator || speaker.muted) return
    if (!(PHRASES as readonly unknown[]).includes(phrase)) return
    if (phrases.filter((p) => p.playerId === speaker.id).length >= MAX_PHRASES_PER_PLAYER) return
    if ((PHRASES_ABOUT as readonly unknown[]).includes(phrase)) {
      const target = typeof targetId === 'string' ? players[targetId] : undefined
      if (!target || target.isSpectator || target.id === speaker.id) return
      phrases.push({ playerId: speaker.id, phrase: phrase as Phrase, targetId: target.id })
    } else phrases.push({ playerId: speaker.id, phrase: phrase as Phrase })
    this.broadcast()
  }

  /**
   * One defence per vote, with fixed deadlines: speaking, or saying nothing,
   * starts a single short rethink. Nothing else moves the clock.
   */
  private enterDefence(defendantId: string) {
    this.clearTalk()
    this.voteChanges.clear()
    this.state.defendantId = defendantId
    this.state.phase = 'defence'
    this.state.talkEndsAt = Date.now() + DEFENCE_SPEAK_SECONDS * 1000
    this.logEvent({ kind: 'phase', phase: 'defence' })
    this.scheduleTalkEnd()
    this.broadcast()
  }

  /** Returns an error code for the defendant, or null. */
  private handleDefence(userId: string | undefined, raw: string): string | null {
    const { phase, defendantId, defenceText, players } = this.state
    if (phase !== 'defence' || !userId || userId !== defendantId) return null
    if (defenceText !== null) return null
    const word = players[userId]?.isImposter ? this.state.imposterWord : this.state.word
    const text = cleanDefence(players[userId]?.muted ? '' : raw, word)
    if (text === null) return 'DEFENCE_WORD'
    if (this.blocksRudeWords() && textFailsProfanityFilter(text)) {
      return 'DEFENCE_PROFANITY'
    }
    this.state.defenceText = text
    this.logEvent({ kind: 'defence', playerId: userId, clue: text || undefined })
    this.state.talkEndsAt = Date.now() + DEFENCE_RETHINK_SECONDS * 1000
    this.scheduleTalkEnd()
    this.broadcast()
    return null
  }

  /** Shares the vote timer: a talk and an open vote never overlap. */
  private scheduleTalkEnd() {
    if (this.voteEndTimer) clearTimeout(this.voteEndTimer)
    const ms = Math.max(0, (this.state.talkEndsAt ?? 0) - Date.now())
    this.voteEndTimer = this.later(() => {
      this.voteEndTimer = null
      if (this.state.phase === 'discussion') this.startVotingPhase()
      else if (this.state.phase === 'defence') this.resolveVotes()
    }, ms)
  }

  private clearTalk() {
    this.state.talkEndsAt = null
    this.state.speakingOrder = []
    this.state.phrases = []
    this.state.defendantId = null
    this.state.defenceText = null
    this.state.voteTied = false
  }

  private startVotingPhase() {
    this.clearClueScheduling()
    this.clearVoteScheduling()
    this.clearTalk()
    for (const p of Object.values(this.state.players)) {
      p.hasVoted = false
      p.votedFor = null
    }
    this.state.votes = {}
    this.state.wagers = {}
    this.state.voteSession += 1
    this.state.currentTurnId = null
    this.state.phase = 'voting'
    const vs = this.state.gameSettings.voteSeconds
    const sec =
      typeof vs === 'number' && Number.isFinite(vs)
        ? Math.min(MAX_VOTE_SECONDS, Math.max(MIN_VOTE_SECONDS, Math.round(vs)))
        : DEFAULT_VOTE_SECONDS
    this.state.voteEndsAt = Date.now() + sec * 1000
    this.logEvent({ kind: 'phase', phase: 'voting', cycle: this.state.clueCycle })
    this.broadcast()
    this.scheduleVoteEnd()
  }

  /** Majority skip: skipCount * 2 > n (strict majority of eligible voters). */
  private enterClueWriteAfterSkip() {
    this.clearVoteScheduling()
    this.state.voteEndsAt = null
    this.clearClueScheduling()
    for (const p of Object.values(this.state.players)) {
      p.hasVoted = false
      p.votedFor = null
    }
    this.state.votes = {}
    this.state.wagers = {}
    this.state.suspicion = {}
    this.state.pointing = {}
    this.logEvent({ kind: 'skip_return', cycle: this.state.clueCycle })
    this.enterClueWrite()
  }

  private tryEarlyClueReveal() {
    if (this.state.phase !== 'clue_write') return
    const active = Object.values(this.state.players).filter((p) => !p.isSpectator)
    if (active.length === 0) return
    const allIn = active.every((p) => this.privateClues[p.id] !== undefined)
    if (!allIn) return
    this.finishClueWritePhase()
    void this.persistMeta()
    this.broadcast()
  }

  private stopPointingAt(targetId: string) {
    for (const [who, target] of Object.entries(this.state.pointing)) {
      if (target === targetId) delete this.state.pointing[who]
    }
  }

  private serializeForViewer(viewerId: string | undefined): Record<string, unknown> {
    const secrets = redactSecretsForViewer(
      this.state.phase,
      this.state.word,
      this.state.imposterWord,
      this.state.players,
      viewerId,
    )
    const base: Record<string, unknown> = {
      ...this.state,
      word: secrets.word,
      imposterWord: secrets.imposterWord,
      twist: this.state.phase === 'reveal' ? this.state.twist : null,
      innocentId:
        this.state.phase === 'reveal' ||
        (viewerId && secrets.players[viewerId]?.role === 'detective')
          ? this.state.innocentId
          : null,
      category:
        this.state.phase === 'reveal' || (viewerId && secrets.players[viewerId]?.isImposter)
          ? this.state.category
          : null,
      players: secrets.players,
      // The seat this socket really holds; null for refused or not-yet-joined sockets.
      viewerId: viewerId ?? null,
      protocol: PROTOCOL,
      trace: this.log.trace,
    }
    if (this.state.phase === 'lobby') base.pairsLeft = this.pairsLeft()
    if (this.state.phase === 'reveal' && this.state.winner) {
      // Tells the client to wait for its receipt instead of saving an unverified row.
      base.signedResults = roundResultSecret(this.env) !== null && !this.isPractice()
    }
    if (['voting', 'defence', 'final_guess'].includes(this.state.phase)) {
      // Ballots are secret until reveal: who has voted is public, for whom is not.
      const mine = viewerId ? this.state.votes[viewerId] : undefined
      base.votes = viewerId && mine !== undefined ? { [viewerId]: mine } : {}
      const stake = viewerId ? this.state.wagers[viewerId] : undefined
      base.wagers = viewerId && stake !== undefined ? { [viewerId]: stake } : {}
      for (const p of Object.values(secrets.players)) {
        if (p.id !== viewerId) p.votedFor = null
      }
    }
    base.canExtend = this.canExtend()
    base.canPause = this.state.pauseUsedMs < PAUSE_MS_PER_ROUND
    // Spectators' suspects are theirs alone until the round is over.
    if (this.state.phase === 'reveal') base.predictions = this.predictions
    else if (viewerId && this.predictions[viewerId]) base.myPrediction = this.predictions[viewerId]
    if (this.state.phase === 'clue_write') {
      // Already read out this round, so nothing new: lets the client warn about repeats.
      base.earlierClues = [
        ...new Set(this.roundEvents.flatMap((e) => (e.kind === 'clue' && e.clue ? [e.clue] : []))),
      ]
      const cluesSubmitted: Record<string, boolean> = {}
      for (const p of Object.values(this.state.players)) {
        if (p.isSpectator) continue
        cluesSubmitted[p.id] = this.privateClues[p.id] !== undefined
      }
      base.cluesSubmitted = cluesSubmitted
      base.revealedClues = {}
      if (viewerId) {
        const mine = this.privateClues[viewerId]
        base.myClue = mine !== undefined ? mine : null
      } else {
        base.myClue = null
      }
    } else {
      base.myClue = undefined
      base.cluesSubmitted = undefined
    }
    base.clueStrictWord = strictClueWordEnabled(this.env)
    // The round timeline is reveal-only: absent from every earlier message.
    base.roundTimeline =
      this.state.phase === 'reveal' ? this.roundEvents.map((e) => ({ ...e })) : undefined

    if (
      this.state.phase === 'lobby' &&
      viewerId === this.state.hostId &&
      this.nextCustomPair
    ) {
      base.nextRoundWords = {
        word: this.nextCustomPair.word,
        imposterWord: this.nextCustomPair.imposterWord,
        category: this.nextCustomPair.category ?? null,
      }
    } else {
      base.nextRoundWords = undefined
    }

    return base
  }

  private async persistMeta() {
    try {
      await this.ctx.storage.put(STORAGE_STATS, JSON.stringify(this.state.stats))
      await this.ctx.storage.put(STORAGE_ROUND, String(this.state.round))
    } catch {
      /* storage failures should not crash the room */
    }
  }

  onConnect(conn: Connection, ctx?: { request: Request }) {
    if ([...this.getConnections()].length > MAX_SOCKETS) {
      this.turnAway(conn, 'FULL')
      return
    }
    this.wakeups.clear('forget')
    if (!this.wakeups.has('quiet')) this.moved()
    const address = ctx?.request.headers.get(FROM_HEADER)
    if (address) this.addresses.set(conn.id, address)
    this.seat(conn, this.connToUser.get(conn.id) ?? null)
    const uid = this.connToUser.get(conn.id)
    conn.send(JSON.stringify(this.serializeForViewer(uid)))
  }

  private lastMove = 0

  /** Somebody at the table did something. */
  private moved() {
    this.lastMove = Date.now()
    this.wakeups.set('quiet', this.lastMove + QUIET_MS, QUIET_SLACK_MS)
  }

  async onAlarm() {
    for (const name of this.wakeups.due(Date.now())) {
      if (name === 'list') this.updateListing(true)
      else if (name === 'quiet') this.sendQuietHome()
      else if (name === 'forget') await this.forgetRoom()
    }
  }

  /** Without this, every code anybody ever used would stay in storage. */
  private async forgetRoom() {
    if ([...this.getConnections()].length > 0) return
    this.wakeups.reset()
    this.lastSnapshot = ''
    this.bans = []
    this.usedPairs = []
    this.state = this.defaultState()
    await this.ctx.storage.deleteAll()
  }

  private sendQuietHome() {
    const open = [...this.getConnections()]
    if (open.length === 0) return
    if (Date.now() - this.lastMove < QUIET_MS) this.wakeups.set('quiet', this.lastMove + QUIET_MS)
    else for (const conn of open) this.turnAway(conn, 'QUIET')
  }

  /** A socket sending far more than anybody could play is ignored until it slows down. */
  private isFlooding(conn: Connection): boolean {
    const connId = conn.id
    const now = Date.now()
    const seen = this.messageCounts.get(connId)
    if (!seen || now - seen.since >= MESSAGE_WINDOW_MS) {
      this.messageCounts.set(connId, { since: now, count: 1 })
      return false
    }
    seen.count += 1
    if (seen.count === HANG_UP_AT) this.hangUp(conn, 'flood')
    return seen.count > MESSAGES_PER_WINDOW
  }

  /** Per connection: messages that made no sense, and ones that person may not send. */
  private readonly strikes = new Map<string, number>()
  private readonly denials = new Map<string, number>()

  /** Our own page never sends nonsense, so a socket that keeps doing it is hung up on. */
  private strike(conn: Connection) {
    const count = (this.strikes.get(conn.id) ?? 0) + 1
    this.strikes.set(conn.id, count)
    if (count === MAX_STRIKES) this.hangUp(conn, 'nonsense')
  }

  /**
   * An honest click can arrive just after the host changed, so nothing happens to the sender.
   * The log keeps the first few: somebody trying doors must not fill it.
   */
  private noteDenied(conn: Connection, type: string) {
    const count = (this.denials.get(conn.id) ?? 0) + 1
    this.denials.set(conn.id, count)
    if (count <= DENIALS_LOGGED) this.log.denied(type, this.state.phase)
  }

  private hangUp(conn: Connection, why: 'flood' | 'nonsense') {
    this.log.hungUp(why, this.state.phase)
    conn.close(1008, why)
  }

  /** A timer that breaks is reported, and leaves the room standing. */
  private later(work: () => void, ms: number): ReturnType<typeof setTimeout> {
    return setTimeout(() => {
      try {
        work()
      } catch (error) {
        void reportServerError(this.env, 'timer', error, this.log.trace)
      }
    }, ms)
  }

  onException(error: unknown) {
    void reportServerError(this.env, 'room', error, this.log.trace)
  }

  onError(_conn: unknown, error?: unknown) {
    void reportServerError(this.env, 'room', error, this.log.trace)
  }

  async onMessage(sender: Connection, message: string | ArrayBuffer | ArrayBufferView) {
    if (this.isFlooding(sender)) return
    try {
      await this.handleMessage(sender, message)
      // The room may sleep after this, and wakes with only what was saved.
      this.saveSnapshot()
    } catch (error) {
      void reportServerError(this.env, 'message', error, this.log.trace)
    }
  }

  private async handleMessage(sender: Connection, message: string | ArrayBuffer | ArrayBufferView) {
    const size = typeof message === 'string' ? message.length : message.byteLength
    const read = size > MAX_MESSAGE_LENGTH ? null : readMessage(typeof message === 'string' ? message : new TextDecoder().decode(message))
    if (!read) {
      this.strike(sender)
      return
    }
    const from = this.userForConn(sender)
    if (!mayDo(read.type, from === undefined ? undefined : this.state.players[from], from !== undefined && from === this.state.hostId)) {
      this.noteDenied(sender, read.type)
      return
    }
    const msg = read as {
      type: string
      userId?: string
      name?: string
      avatar?: string
      targetId?: string
      reason?: unknown
      on?: unknown
      language?: unknown
      wager?: unknown
      phrase?: unknown
      reaction?: unknown
      rating?: unknown
      skip?: boolean
      accessToken?: string
      partyJwt?: string
      seatKey?: string
      seatCode?: string
      protocol?: number
      word?: string
      imposterWord?: string
      category?: string
      packId?: string
      text?: string
      writeSeconds?: number
      maxClueRounds?: number
    }

    // A forgotten tab that reconnects is not somebody at the table.
    if (msg.type !== 'JOIN' && this.userForConn(sender)) this.moved()
    if (this.state.pausedAt !== null && PLAY_MOVES.has(msg.type)) return

    switch (msg.type) {
      case 'JOIN':
        if (protocolOf(msg.protocol) < this.oldestClient) {
          this.refuse(sender, 'OLD_CLIENT')
          break
        }
        if (
          typeof msg.userId === 'string' &&
          msg.userId.length > 0 &&
          typeof msg.name === 'string'
        ) {
          await this.handleJoin(
            {
              userId: msg.userId,
              name: msg.name,
              avatar: msg.avatar ?? '',
              accessToken: msg.accessToken,
              partyJwt: msg.partyJwt,
              seatKey: msg.seatKey,
              seatCode: msg.seatCode,
            },
            sender
          )
        }
        break
      case 'START_GAME':
        if (this.userForConn(sender) === this.state.hostId) {
          if (!this.nextCustomPair) {
            const pack = getWordPack(this.state.wordPackId)
            if (pack.pairs.length === 0) {
              sender.send(JSON.stringify({ type: 'ERROR', code: 'EMPTY_WORD_PACK' }))
              break
            }
          }
          this.startGame()
        }
        break
      case 'PAUSE':
        if (this.userForConn(sender) === this.state.hostId) this.pause()
        break
      case 'RESUME':
        if (this.userForConn(sender) === this.state.hostId) this.resume()
        break
      case 'EXTEND_CLOCK':
        if (this.userForConn(sender) === this.state.hostId) this.extendClock()
        break
      case 'SET_PUBLIC_TABLE': {
        if (this.userForConn(sender) !== this.state.hostId) break
        if (msg.on !== true) {
          this.state.publicTable = null
        } else {
          // Listing starts in the lobby, so nobody is surprised by strangers mid-round.
          if (this.state.phase !== 'lobby' || !this.publicCode() || !tableDirectory(this.env)) break
          if (await this.keptFromPublic(this.idsOf(this.state.hostId))) {
            sender.send(JSON.stringify({ type: 'ERROR', code: 'PUBLIC_BLOCKED' }))
            break
          }
          // Asking takes a moment, and the table may have moved on.
          if (this.userForConn(sender) !== this.state.hostId || this.state.phase !== 'lobby') break
          this.state.publicTable = { language: TABLE_LANGUAGES.find((l) => l === msg.language) ?? 'en' }
          this.swapRudeNames()
        }
        this.broadcast()
        break
      }
      case 'REPORT_PLAYER':
        await this.reportPlayer(sender, msg.targetId, msg.reason)
        break
      case 'SET_INVITE_PREVIEW':
        if (this.userForConn(sender) === this.state.hostId) {
          this.state.invitePreview = msg.on === true
          this.broadcast()
        }
        break
      case 'PREDICT':
        this.predict(this.userForConn(sender), msg.targetId)
        break
      case 'CLEAR_VOTE':
        this.clearVote(this.userForConn(sender))
        break
      case 'SET_READY':
        this.setReady(this.userForConn(sender), (msg as { ready?: unknown }).ready === true)
        break
      case 'ACTIVE': {
        const uid = this.userForConn(sender)
        if (uid && this.state.players[uid]?.ready) this.watchReady(uid)
        break
      }
      case 'TRANSFER_HOST':
      case 'KICK_PLAYER':
      case 'BAN_PLAYER':
      case 'MUTE_PLAYER':
        this.moderate(this.userForConn(sender), msg.type, msg.targetId)
        break
      case 'GET_SEAT_CODE':
        this.sendSeatCode(sender)
        break
      case 'CAST_VOTE': {
        const voterId = this.userForConn(sender)
        if (!voterId) break
        if (msg.skip === true) {
          this.handleVote(voterId, VOTE_SKIP)
        } else if (typeof msg.targetId === 'string' && msg.targetId.length > 0) {
          this.handleVote(voterId, msg.targetId, msg.wager)
        }
        break
      }
      case 'SAY':
        this.handlePhrase(this.userForConn(sender), msg.phrase, msg.targetId)
        break
      case 'SHARE_REPLAY':
        if (isOff(this.env, 'replays')) break
        await this.shareReplay(this.userForConn(sender))
        break
      case 'UNSHARE_REPLAY':
        await this.unshareReplay(this.userForConn(sender))
        break
      case 'REACT':
        this.handleReaction(this.userForConn(sender), msg.reaction)
        break
      case 'DEFEND': {
        if (typeof msg.text !== 'string') break
        const code = this.handleDefence(this.userForConn(sender), plainText(msg.text))
        if (code) sender.send(JSON.stringify({ type: 'ERROR', code }))
        break
      }
      case 'RATE_PAIR': {
        const raterId = this.userForConn(sender)
        if (raterId) this.ratePair(raterId, msg.rating)
        break
      }
      case 'RESPIN_WHEEL':
        if (
          this.userForConn(sender) === this.state.hostId &&
          this.state.wheelNext &&
          !this.state.wheelNext.respun
        ) {
          this.turnWheel(true)
          this.broadcast()
        }
        break
      case 'SUBMIT_GUESS':
        if (typeof msg.text === 'string') this.handleGuess(this.userForConn(sender), plainText(msg.text))
        break
      case 'NEXT_ROUND':
        if (this.userForConn(sender) === this.state.hostId) await this.nextRound()
        break
      case 'BACK_TO_LOBBY':
        if (this.userForConn(sender) === this.state.hostId) this.backToLobby()
        break
      case 'END_GAME':
        if (this.userForConn(sender) === this.state.hostId) this.endGame()
        break
      case 'SET_NEXT_WORDS':
        if (
          this.userForConn(sender) === this.state.hostId &&
          this.state.phase === 'lobby' &&
          typeof msg.word === 'string' &&
          typeof msg.imposterWord === 'string'
        ) {
          const pair = normalizeWordPair(plainText(msg.word), plainText(msg.imposterWord))
          const text =
            typeof msg.category === 'string' ? plainText(msg.category).slice(0, WORD_MAX_LEN) : ''
          // A category that is the crew word would hand it to the imposter.
          if (!pair || isCorrectGuess(text, pair.word)) {
            sender.send(JSON.stringify({ type: 'ERROR', code: 'INVALID_NEXT_WORDS' }))
          } else if (
            this.blocksRudeWords() &&
            (pairFailsProfanityFilter(pair.word, pair.imposterWord) ||
              textFailsProfanityFilter(text))
          ) {
            sender.send(JSON.stringify({ type: 'ERROR', code: 'WORDS_PROFANITY' }))
          } else {
            this.nextCustomPair = { ...pair, category: text ? { text } : null }
            this.state.hasCustomNextRound = true
            this.broadcast()
          }
        }
        break
      case 'SET_WORD_PACK':
        if (
          this.userForConn(sender) === this.state.hostId &&
          this.state.phase === 'reveal' &&
          typeof msg.packId === 'string' &&
          isValidPackId(msg.packId)
        ) {
          // This round's results still belong to the old pack.
          this.state.nextPackId = msg.packId === this.state.wordPackId ? null : msg.packId
          this.broadcast()
        } else if (
          this.userForConn(sender) === this.state.hostId &&
          this.state.phase === 'lobby' &&
          typeof msg.packId === 'string'
        ) {
          if (!isValidPackId(msg.packId)) {
            sender.send(JSON.stringify({ type: 'ERROR', code: 'INVALID_WORD_PACK' }))
          } else {
            this.state.wordPackId = msg.packId
            // Words queued before a family pack was picked have to pass its filter too.
            const queued = this.nextCustomPair
            const text = queued?.category && 'text' in queued.category ? queued.category.text : ''
            if (
              queued &&
              this.blocksRudeWords() &&
              (pairFailsProfanityFilter(queued.word, queued.imposterWord) ||
                textFailsProfanityFilter(text))
            ) {
              this.nextCustomPair = null
              this.state.hasCustomNextRound = false
              sender.send(JSON.stringify({ type: 'ERROR', code: 'WORDS_PROFANITY' }))
            }
            this.swapRudeNames()
            this.broadcast()
          }
        }
        break
      case 'ROLL_PACK_PAIR':
        if (this.userForConn(sender) === this.state.hostId && this.state.phase === 'lobby') {
          const pack = getWordPack(this.state.wordPackId)
          const drawn = drawPair(this.pairsInPlay(), this.usedPairs)
          if (!drawn) {
            sender.send(JSON.stringify({ type: 'ERROR', code: 'EMPTY_WORD_PACK' }))
          } else {
            const pick = drawn.pair
            this.nextCustomPair = {
              packId: pack.id,
              word: pick[0],
              imposterWord: pick[1],
              category: { id: categoryFor(pack, pick[0]) },
            }
            this.state.hasCustomNextRound = true
            this.broadcast()
          }
        }
        break
      case 'CLEAR_NEXT_WORDS':
        if (this.userForConn(sender) === this.state.hostId && this.state.phase === 'lobby') {
          this.nextCustomPair = null
          this.state.hasCustomNextRound = false
          this.broadcast()
        }
        break
      case 'SET_GAME_SETTINGS': {
        const settings = msg as Partial<GameSettings>
        if (this.userForConn(sender) === this.state.hostId && this.state.phase === 'lobby') {
          if (typeof settings.writeSeconds === 'number' && Number.isFinite(settings.writeSeconds)) {
            const w = Math.round(settings.writeSeconds)
            this.state.gameSettings.writeSeconds = Math.min(
              MAX_WRITE_SECONDS,
              Math.max(MIN_WRITE_SECONDS, w)
            )
          }
          if (typeof settings.maxClueRounds === 'number' && Number.isFinite(settings.maxClueRounds)) {
            const m = Math.round(settings.maxClueRounds)
            this.state.gameSettings.maxClueRounds = Math.min(
              MAX_CLUE_ROUNDS,
              Math.max(MIN_CLUE_ROUNDS, m)
            )
          }
          if (typeof settings.voteSeconds === 'number' && Number.isFinite(settings.voteSeconds)) {
            const v = Math.round(settings.voteSeconds)
            this.state.gameSettings.voteSeconds = Math.min(
              MAX_VOTE_SECONDS,
              Math.max(MIN_VOTE_SECONDS, v)
            )
          }
          if (MATCH_TARGETS.includes(settings.matchTarget as number)) {
            this.state.gameSettings.matchTarget = settings.matchTarget as number
            if (this.state.gameSettings.matchTarget > 0) this.state.gameSettings.seriesRounds = 0
          }
          if (SERIES_ROUNDS.includes(settings.seriesRounds as number)) {
            this.state.gameSettings.seriesRounds = settings.seriesRounds as number
            if (this.state.gameSettings.seriesRounds > 0) this.state.gameSettings.matchTarget = 0
          }
          if (WORD_LEVELS.includes(settings.wordLevel as WordLevel)) {
            this.state.gameSettings.wordLevel = settings.wordLevel as WordLevel
          }
          if (DISCUSSION_SECONDS.includes(settings.discussionSeconds as number)) {
            this.state.gameSettings.discussionSeconds = settings.discussionSeconds as number
          }
          for (const key of BOOLEAN_SETTINGS) {
            const on = settings[key]
            if (typeof on === 'boolean') this.state.gameSettings[key] = on
          }
          this.broadcast()
        }
        break
      }
      case 'SUBMIT_CLUE': {
        const uid = this.userForConn(sender)
        if (!uid || typeof msg.text !== 'string') break
        const code = this.submitClue(uid, plainText(msg.text))
        if (code) sender.send(JSON.stringify({ type: 'ERROR', code }))
        break
      }
      case 'ADD_BOT':
        if (this.userForConn(sender) === this.state.hostId && this.state.phase === 'lobby') {
          this.addBot()
        }
        break
      case 'REMOVE_BOT':
        if (
          this.userForConn(sender) === this.state.hostId &&
          this.state.phase === 'lobby' &&
          typeof msg.targetId === 'string' &&
          this.state.players[msg.targetId]?.isBot
        ) {
          delete this.state.players[msg.targetId]
          delete this.state.scores[msg.targetId]
          this.broadcast()
        }
        break
      case 'BUMP_SUSPICION': {
        const uid = this.userForConn(sender)
        if (!uid || typeof msg.targetId !== 'string') break
        if (this.state.phase !== 'clue_reveal') break
        const me = this.state.players[uid]
        if (!me || me.isSpectator) break
        if (msg.targetId === uid) break
        if (!this.state.players[msg.targetId] || this.state.players[msg.targetId]!.isSpectator)
          break
        this.state.suspicion[msg.targetId] = (this.state.suspicion[msg.targetId] ?? 0) + 1
        this.state.pointing[uid] = msg.targetId
        this.logMark('suspect', uid, msg.targetId)
        this.broadcast()
        break
      }
      case 'REDUCE_SUSPICION': {
        const uid = this.userForConn(sender)
        if (!uid || typeof msg.targetId !== 'string') break
        if (this.state.phase !== 'clue_reveal') break
        const me = this.state.players[uid]
        if (!me || me.isSpectator) break
        if (msg.targetId === uid) break
        if (!this.state.players[msg.targetId] || this.state.players[msg.targetId]!.isSpectator)
          break
        const cur = this.state.suspicion[msg.targetId] ?? 0
        if (cur <= 0) break
        this.state.suspicion[msg.targetId] = cur - 1
        this.logMark('unsuspect', uid, msg.targetId)
        if (this.state.pointing[uid] === msg.targetId) delete this.state.pointing[uid]
        if (this.state.suspicion[msg.targetId] === 0) {
          delete this.state.suspicion[msg.targetId]
          this.stopPointingAt(msg.targetId)
        }
        this.broadcast()
        break
      }
      case 'CONTINUE_CLUE_REVEAL':
        if (this.userForConn(sender) === this.state.hostId && this.state.phase === 'clue_reveal') {
          if (this.state.clueCycle >= this.state.gameSettings.maxClueRounds) {
            this.moveToVote()
          } else {
            this.state.clueCycle += 1
            this.state.suspicion = {}
            this.state.pointing = {}
            if (this.state.gameSettings.newWordPairEachClueCycle) {
              this.rollNewPairAndImposterForClueCycle()
            }
            this.enterClueWrite()
          }
          this.broadcast()
        }
        break
      case 'CALL_VOTE': {
        const uid = this.userForConn(sender)
        if (!uid) break
        const pl = this.state.players[uid]
        if (!pl || pl.isSpectator) break
        if (this.state.phase === 'discussion') {
          // A vote is already on its way, so this does not use up a call.
          this.logEvent({ kind: 'call_vote', playerId: uid, cycle: this.state.clueCycle })
          this.startVotingPhase()
          break
        }
        if (this.state.phase !== 'clue_write' && this.state.phase !== 'clue_reveal') break
        if (this.state.phase === 'clue_write' && !this.privateClues[uid]) {
          sender.send(JSON.stringify({ type: 'ERROR', code: 'CALL_VOTE_NEEDS_CLUE' }))
          break
        }
        const calls = this.voteCalls.get(uid) ?? 0
        if (calls >= MAX_VOTE_CALLS_PER_ROUND) {
          sender.send(JSON.stringify({ type: 'ERROR', code: 'CALL_VOTE_LIMIT' }))
          break
        }
        this.voteCalls.set(uid, calls + 1)
        if (this.state.phase === 'clue_write') this.finishClueWritePhase('vote_called')
        this.logEvent({ kind: 'call_vote', playerId: uid, cycle: this.state.clueCycle })
        this.moveToVote()
        break
      }
    }
  }

  private predict(userId: string | undefined, targetId: unknown) {
    const { players, phase } = this.state
    if (!userId || !players[userId]?.isSpectator || !PREDICT_PHASES.includes(phase)) return
    if (typeof targetId !== 'string' || !Object.hasOwn(players, targetId)) return
    if (players[targetId]!.isSpectator) return
    this.predictions[userId] = targetId
    this.broadcast()
  }

  private scorePredictions() {
    for (const [id, targetId] of Object.entries(this.predictions)) {
      const { players, seers } = this.state
      if (!players[id]) continue
      const { right = 0, total = 0 } = seers[id] ?? {}
      seers[id] = {
        name: players[id].name,
        right: right + (players[targetId]?.isImposter ? 1 : 0),
        total: total + 1,
      }
    }
    this.state.seers = Object.fromEntries(Object.entries(this.state.seers).slice(-MAX_SEERS))
  }

  private setReady(userId: string | undefined, ready: boolean) {
    const player = this.state.players[userId ?? '']
    if (!player || this.state.phase !== 'lobby' || (player.ready ?? false) === ready) return
    player.ready = ready
    if (ready) this.watchReady(player.id)
    else this.stopWatchingReady(player.id)
    this.broadcast()
  }

  /** (Re)starts the countdown after which a ready player counts as away. */
  private watchReady(userId: string) {
    this.stopWatchingReady(userId)
    this.readyTimers.set(
      userId,
      this.later(() => this.setReady(userId, false), READY_IDLE_MS)
    )
  }

  private stopWatchingReady(userId: string) {
    clearTimeout(this.readyTimers.get(userId) ?? null)
    this.readyTimers.delete(userId)
  }

  private clearReady() {
    for (const p of Object.values(this.state.players)) {
      p.ready = false
      this.stopWatchingReady(p.id)
    }
  }

  /** Host tools. The host cannot use them on themself, and bots only leave through REMOVE_BOT. */
  private moderate(userId: string | undefined, action: string, targetId: unknown) {
    const { players, hostId } = this.state
    const host = players[userId ?? '']
    // hasOwn: a crafted id such as "__proto__" must not reach anything that is not a player.
    const target =
      typeof targetId === 'string' && Object.hasOwn(players, targetId)
        ? players[targetId]
        : undefined
    if (!host || host.id !== hostId || !target || target.isBot || target.id === hostId) return
    const log = (kind: ModEntry['kind']) => {
      const id = (this.state.modLog.at(-1)?.id ?? 0) + 1
      const entry = { id, kind, by: host.name, name: target.name }
      this.state.modLog = [...this.state.modLog, entry].slice(-MOD_LOG_SIZE)
    }
    if (action === 'TRANSFER_HOST') {
      log('host')
      this.state.hostId = target.id
      this.broadcast()
    } else if (action === 'MUTE_PLAYER') {
      target.muted = !target.muted
      log(target.muted ? 'mute' : 'unmute')
      if (target.muted) this.hideWordsOf(target.id)
      this.broadcast()
    } else {
      const ban = action === 'BAN_PLAYER'
      if (ban) this.addBan(target.id)
      log(ban ? 'ban' : 'kick')
      this.unseat(target.id, ban ? 'BANNED' : 'KICKED')
      this.cancelGraceForUser(target.id)
      this.finalizePlayerDisconnect(target.id)
    }
  }

  /** Blank what a newly muted player has already put on the table this round. */
  private hideWordsOf(userId: string) {
    if (this.state.revealedClues[userId]) this.state.revealedClues[userId] = ''
    this.state.phrases = this.state.phrases.filter((p) => p.playerId !== userId)
    if (this.state.defendantId === userId && this.state.defenceText) this.state.defenceText = ''
    for (const event of this.roundEvents) {
      if (event.playerId !== userId) continue
      if (event.kind === 'clue') event.clue = ''
      else if (event.kind === 'defence') event.clue = undefined
    }
  }

  /** Take every socket off a seat and tell it why. */
  private unseat(userId: string, code: 'KICKED' | 'BANNED' | 'BLOCKED' | 'SEAT_MOVED') {
    for (const conn of this.getConnections()) {
      if (this.connToUser.get(conn.id) !== userId) continue
      this.seat(conn, null)
      conn.send(JSON.stringify({ type: 'ERROR', code }))
    }
  }

  private addBan(userId: string) {
    const now = Date.now()
    const ban = { id: userId, seatKey: this.seatKeys.get(userId) ?? null, until: now + BAN_MS }
    this.bans = [...this.bans.filter((b) => b.until > now), ban].slice(-MAX_BANS)
    this.ctx.storage.put(STORAGE_BANS, JSON.stringify(this.bans)).catch(() => {
      /* the ban still holds until the room restarts */
    })
  }

  /** The seat key catches a banned browser that comes back under a new player id. */
  private isBanned(userId: string, seatKey: string | null): boolean {
    const now = Date.now()
    return this.bans.some(
      (b) => b.until > now && (b.id === userId || (seatKey !== null && b.seatKey === seatKey))
    )
  }

  /** What a report or a block recognises somebody by. */
  private idsFor(connId: string, seatKey: string | null | undefined): string[] {
    const address = this.addresses.get(connId)
    return [...(address ? [`address:${address}`] : []), ...(seatKey ? [`seat:${seatKey}`] : [])]
  }

  private idsOf(userId: string): string[] {
    const seatKey = this.seatKeys.get(userId)
    const conns = [...this.connToUser].filter(([, id]) => id === userId).map(([connId]) => connId)
    return [...new Set([...this.idsFor('', seatKey), ...conns.flatMap((c) => this.idsFor(c, null))])]
  }

  /** Repeat offenders cannot sit at public tables for a while. Without the list, nobody is turned away. */
  private async keptFromPublic(ids: string[]): Promise<boolean> {
    const tables = tableDirectory(this.env)
    if (!tables || ids.length === 0) return false
    try {
      return await tables.isBlocked(ids)
    } catch {
      return false
    }
  }

  /** Public tables only: friends sort it out themselves, and the host has Remove and Ban. */
  private async reportPlayer(sender: Connection, targetId: unknown, rawReason: unknown) {
    const { players } = this.state
    const uid = this.userForConn(sender)
    const code = this.publicCode()
    const tables = tableDirectory(this.env)
    const reason = REPORT_REASONS.find((r) => r === rawReason)
    if (!uid || !players[uid] || !code || !tables || !reason || !this.state.publicTable) return
    if (typeof targetId !== 'string' || targetId === uid || !Object.hasOwn(players, targetId)) return
    const target = players[targetId]!
    if (target.isBot) return
    const who = this.idsOf(uid)[0]
    if (!who) return
    // The address, when there is one, says who is reporting: a second browser is not a second person.
    const reporter = this.addresses.get(sender.id) ? `address:${this.addresses.get(sender.id)}` : who
    const said = this.roundEvents.flatMap((e) => (e.playerId === targetId && e.clue ? [e.clue] : []))
    try {
      const blocked = await tables.reportPlayer({ code, who: reporter, target: this.idsOf(targetId), reason, seen: { name: target.name, said } })
      if (!blocked || !this.state.players[targetId] || !this.state.publicTable) return
      this.unseat(targetId, 'BLOCKED')
      this.cancelGraceForUser(targetId)
      this.finalizePlayerDisconnect(targetId)
    } catch {
      /* the list is away; the host can still remove them */
    }
  }

  private seatName(name: string): string {
    return name && this.blocksRudeWords() && textFailsProfanityFilter(name) ? SWAPPED_NAME : name
  }

  /** For when a table starts minding its language with people already seated. */
  private swapRudeNames() {
    for (const p of Object.values(this.state.players)) p.name = this.seatName(p.name)
  }

  private sendSeatCode(conn: Connection) {
    const userId = this.connToUser.get(conn.id)
    if (!userId || !this.state.players[userId]) return
    this.dropSeatCodes(userId)
    const code = makeSeatCode()
    const expiresAt = Date.now() + SEAT_CODE_MS
    this.seatCodes.set(code, { userId, expiresAt })
    // Codes are never saved, so the room stays awake while one is out.
    this.later(() => this.seatCodes.delete(code), SEAT_CODE_MS)
    conn.send(JSON.stringify({ type: 'SEAT_CODE', code, expiresAt }))
  }

  private dropSeatCodes(userId: string) {
    for (const [code, seat] of this.seatCodes) {
      if (seat.userId === userId || seat.expiresAt <= Date.now()) this.seatCodes.delete(code)
    }
  }

  /**
   * Hand a seat, with everything in it, to the player joining on a new device.
   * They keep their own id, so the whole room is rewritten from the old one.
   */
  private moveSeat(from: string, to: string) {
    this.dropSeatCodes(from)
    this.unseat(from, 'SEAT_MOVED')
    this.cancelGraceForUser(from)
    this.stopWatchingReady(from)
    this.seatKeys.delete(from)
    // Signed for the old id, so it is no use to the new one.
    this.receipts.delete(from)
    if (from === to) return

    // The new device may already be watching from a seat of its own.
    if (this.state.players[to]) {
      this.unseat(to, 'SEAT_MOVED')
      this.cancelGraceForUser(to)
      this.stopWatchingReady(to)
      delete this.state.players[to]
      delete this.privateClues[to]
      delete this.state.scores[to]
      delete this.state.tally[to]
      delete this.state.pairRatings[to]
      delete this.state.seers[to]
      delete this.predictions[to]
    }
    // Players choose their own ids, so only the fields that hold ids are touched.
    // A blanket swap would let an id such as "phase" rewrite the room.
    const s = this.state
    const id = (value: string) => (value === from ? to : value)
    const idOrNull = (value: string | null) => (value === from ? to : value)
    s.players = renameKey(s.players, from, to)
    for (const p of Object.values(s.players)) {
      p.id = id(p.id)
      p.votedFor = idOrNull(p.votedFor)
    }
    s.votes = renameKey(s.votes, from, to)
    for (const voter of Object.keys(s.votes)) s.votes[voter] = id(s.votes[voter]!)
    s.revealedClues = renameKey(s.revealedClues, from, to)
    s.suspicion = renameKey(s.suspicion, from, to)
    s.pointing = renameKey(s.pointing, from, to)
    for (const who of Object.keys(s.pointing)) s.pointing[who] = id(s.pointing[who]!)
    s.scores = renameKey(s.scores, from, to)
    s.roundPoints = renameKey(s.roundPoints, from, to)
    s.wagers = renameKey(s.wagers, from, to)
    s.pairRatings = renameKey(s.pairRatings, from, to)
    s.tally = renameKey(s.tally, from, to)
    s.turnOrder = s.turnOrder.map(id)
    s.speakingOrder = s.speakingOrder.map(id)
    s.hostId = id(s.hostId)
    s.currentTurnId = idOrNull(s.currentTurnId)
    s.defendantId = idOrNull(s.defendantId)
    s.accusedId = idOrNull(s.accusedId)
    s.innocentId = idOrNull(s.innocentId)
    for (const row of [...s.matchWinners, ...s.lastMatch]) row.id = id(row.id)
    if (s.replayLink?.by === from) s.replayLink.by = to
    for (const line of [...s.phrases, ...this.roundEvents]) {
      if (line.playerId === from) line.playerId = to
      if (line.targetId === from) line.targetId = to
    }
    this.privateClues = renameKey(this.privateClues, from, to)
    s.seers = renameKey(s.seers, from, to)
    this.predictions = renameKey(this.predictions, from, to)
    for (const [seer, target] of Object.entries(this.predictions)) {
      this.predictions[seer] = id(target)
    }
    for (const counts of [this.voteCalls, this.voteChanges]) {
      const count = counts.get(from)
      counts.delete(from)
      if (count !== undefined) counts.set(to, count)
    }
    const player = this.state.players[to]!
    player.ready = false
  }

  private cancelGraceForUser(userId: string) {
    const t = this.disconnectGrace.get(userId)
    if (t) {
      clearTimeout(t)
      this.disconnectGrace.delete(userId)
    }
    delete this.state.players[userId]?.awayUntil
  }

  private userHasOpenConnection(userId: string): boolean {
    for (const u of this.connToUser.values()) {
      if (u === userId) return true
    }
    return false
  }

  private finalizePlayerDisconnect(userId: string) {
    if (this.userHasOpenConnection(userId)) return
    // Someone leaving can end the phase, so the clock has to be running.
    this.resume()
    const leaving = this.state.players[userId]
    if (!leaving) return

    if (this.state.phase === 'voting' || this.state.phase === 'defence') {
      this.cleanupVotesForDepartedUser(userId)
    }
    this.state.speakingOrder = this.state.speakingOrder.filter((id) => id !== userId)
    this.state.phrases = this.state.phrases.filter(
      (p) => p.playerId !== userId && p.targetId !== userId
    )
    delete this.privateClues[userId]
    for (const [seer, target] of Object.entries(this.predictions)) {
      if (seer === userId || target === userId) delete this.predictions[seer]
    }
    delete this.state.pointing[userId]
    this.stopPointingAt(userId)
    this.log.about('left', userId, this.state.phase)
    delete this.state.players[userId]
    this.stopWatchingReady(userId)
    this.dropSeatCodes(userId)
    this.seatKeys.delete(userId)
    this.reactedAt.delete(userId)
    this.joinRateByUser.delete(userId)
    if (this.state.hostId === userId) {
      const remaining = Object.keys(this.state.players).filter(
        (id) => !this.state.players[id]!.isBot
      )
      const preferred = remaining.find((id) => !this.state.players[id]!.isSpectator)
      this.state.hostId = preferred ?? remaining[0] ?? ''
    }
    if (this.recoverAfterDeparture(leaving)) return
    if (this.state.phase === 'defence' && userId === this.state.defendantId) {
      this.resolveVotes()
      return
    }
    if (this.state.phase === 'voting') {
      this.tryCompleteVotingIfReady()
      return
    }
    if (this.state.phase === 'clue_write') {
      if (
        this.state.gameSettings.strictTurnOrder &&
        this.state.currentTurnId === userId
      ) {
        this.advanceClueTurn()
        return
      }
      this.tryEarlyClueReveal()
    }
    this.broadcast()
  }

  /**
   * A player is gone for good. Returns true when that ended the round:
   * nobody left to play → clean lobby; last imposter gone, or a real table
   * fell below three → void reveal with no winner and no stats.
   */
  private recoverAfterDeparture(leaving: Player): boolean {
    const phase = this.state.phase
    const players = Object.values(this.state.players)
    // Bots do not keep a room going on their own.
    if (players.every((p) => p.isBot)) {
      const { stats, round } = this.state
      this.resetRound()
      this.nextCustomPair = null
      this.state = { ...this.defaultState(), stats, round }
      this.tableCount = newTableCount()
      // Nobody is left to broadcast to, but the public list still has to hear.
      this.updateListing()
      this.saveSnapshot()
      return true
    }
    if (phase === 'lobby') return false
    const active = players.filter((p) => !p.isSpectator)
    if (active.every((p) => p.isBot)) {
      this.backToLobby()
      return true
    }
    if (phase === 'reveal' || leaving.isSpectator) return false
    if (phase === 'final_guess') {
      // The vote already settled who was caught; walking out cannot undo it.
      if (leaving.id !== this.state.accusedId) return false
      this.finishRound('crew', 'caught_imposter')
      return true
    }
    if (this.state.twist !== 'no_imposter' && !active.some((p) => p.isImposter)) {
      this.voidRound('imposter_left', leaving.name)
      return true
    }
    if (
      this.roundStartPlayers >= RECOMMENDED_MIN_PLAYERS &&
      active.length < RECOMMENDED_MIN_PLAYERS
    ) {
      this.voidRound('too_few_players', leaving.name)
      return true
    }
    return false
  }

  private voidRound(reason: 'imposter_left' | 'too_few_players', departedName: string) {
    this.clearTalk()
    this.clearClueScheduling()
    this.clearVoteScheduling()
    this.state.clueEndsAt = null
    this.state.voteEndsAt = null
    this.state.currentTurnId = null
    this.state.winner = null
    this.state.revealReason = reason
    this.state.departedName = departedName
    this.state.phase = 'reveal'
    this.logEvent({ kind: 'reveal', voided: true })
    this.turnWheel()
    this.broadcast()
  }

  private scheduleDisconnectGrace(userId: string) {
    this.cancelGraceForUser(userId)
    const player = this.state.players[userId]
    if (player) player.awayUntil = Date.now() + DISCONNECT_GRACE_MS
    // Paused: they keep the seat, and the countdown starts when play does.
    if (this.state.pausedAt !== null) return
    this.disconnectGrace.set(
      userId,
      this.later(() => {
        this.disconnectGrace.delete(userId)
        const { phase, players } = this.state
        const leaving = players[userId]
        if (leaving && !leaving.isSpectator && phase !== 'lobby') {
          this.state.gone.push({ id: userId, name: leaving.name })
        }
        this.finalizePlayerDisconnect(userId)
      }, DISCONNECT_GRACE_MS)
    )
  }

  /** Tests raise this. */
  private oldestClient = OLDEST_CLIENT

  private refuse(sender: Connection, code: string) {
    this.log.refused(code, this.state.phase)
    sender.send(JSON.stringify({ type: 'ERROR', code }))
  }

  /** Refused and hung up on, so that waiting costs the table nothing. */
  private turnAway(conn: Connection, code: 'FULL' | 'QUIET') {
    this.refuse(conn, code)
    conn.close(4000, code)
  }

  /** Passes already used here, until they run out. A pass names its table, so no other table needs to know. */
  private readonly usedPasses = new Map<string, number>()

  private useOnce({ id, until }: { id: string; until: number }): boolean {
    for (const [old, end] of this.usedPasses) if (end < Date.now()) this.usedPasses.delete(old)
    if (this.usedPasses.has(id)) return false
    this.usedPasses.set(id, until)
    return true
  }

  private async handleJoin(
    msg: {
      userId: string
      name: string
      avatar: string
      accessToken?: string
      partyJwt?: string
      seatKey?: string
      seatCode?: string
    },
    sender: Connection
  ) {
    const userId = msg.userId.trim().slice(0, 64)
    // A name of nothing but invisible characters still gets a chair.
    const name = this.seatName(plainText(msg.name).slice(0, 40).trim() || (msg.name.trim() && SWAPPED_NAME))
    const avatar = knownPicture(msg.avatar)
    // Bot seats have no key, so nobody may claim one.
    if (!userId || !name || userId.startsWith(BOT_ID_PREFIX)) return

    if (!this.allowJoinAttempt(sender, userId)) {
      this.refuse(sender, 'JOIN_RATE_LIMITED')
      return
    }

    const boundTo = this.connToUser.get(sender.id)
    if (boundTo && boundTo !== userId) {
      this.refuse(sender, 'ALREADY_JOINED')
      return
    }

    let identityVerified = false
    // Web tables are for guests, who have nothing to show. These checks are for tables inside Discord.
    const webTable = (this.name ?? '').startsWith('lobby-')
    if (webTable) {
      /* the seat key is what tells people apart */
    } else if (joinJwtRequired(this.env)) {
      const secret = joinJwtSecret(this.env)
      if (!secret) {
        this.refuse(sender, 'JOIN_PARTY_JWT_MISCONFIG')
        return
      }
      const pj = msg.partyJwt
      if (!pj || typeof pj !== 'string') {
        this.refuse(sender, 'JOIN_PARTY_JWT_REQUIRED')
        return
      }
      const old = this.env.JOIN_JWT_SECRET_OLD?.trim()
      const pass = await checkJoinPass(pj, old ? [secret, old] : [secret], { userId, room: this.name ?? '' })
      if (!pass || !this.useOnce(pass)) {
        this.refuse(sender, 'JOIN_PARTY_JWT_INVALID')
        return
      }
      identityVerified = true
    } else if (joinVerifyEnabled(this.env)) {
      const token = msg.accessToken
      if (!token) {
        this.refuse(sender, 'JOIN_NEED_TOKEN')
        return
      }
      const ok = await verifyDiscordUserId(token, userId, this.env.DISCORD_CLIENT_ID)
      if (!ok) {
        this.refuse(sender, 'JOIN_VERIFY_FAILED')
        return
      }
      identityVerified = true
    }

    const seatKey =
      typeof msg.seatKey === 'string' && SEAT_KEY_RE.test(msg.seatKey) ? msg.seatKey : null
    if (this.isBanned(userId, seatKey)) {
      this.refuse(sender, 'BANNED')
      return
    }
    if (this.state.publicTable && (await this.keptFromPublic(this.idsFor(sender.id, seatKey)))) {
      this.refuse(sender, 'BLOCKED')
      return
    }
    // Checking a pass takes a moment. Meanwhile they may have gone, or asked again under another id.
    if (![...this.getConnections()].some((c) => c.id === sender.id)) return
    if ((this.connToUser.get(sender.id) ?? userId) !== userId) {
      this.refuse(sender, 'ALREADY_JOINED')
      return
    }

    const moving = typeof msg.seatCode === 'string' ? this.seatCodes.get(msg.seatCode) : undefined
    const from = moving && moving.expiresAt > Date.now() ? moving.userId : null
    const mine = this.state.players[userId]
    if (mine && !identityVerified && from !== userId) {
      // A seat taken without a key cannot be reclaimed until its grace ends.
      if (!seatKey || this.seatKeys.get(userId) !== seatKey) {
        this.refuse(sender, 'SEAT_TAKEN')
        return
      }
    }
    // Someone already playing this round cannot swap into another seat.
    const playing = mine && from !== userId && this.state.phase !== 'lobby' && !mine.isSpectator
    let moved: Player | null = null
    if (from !== null && !playing && this.state.players[from]) {
      this.moveSeat(from, userId)
      moved = this.state.players[userId]!
    }
    if (!this.state.players[userId]) {
      if (Object.keys(this.state.players).length >= MAX_SEATS) {
        this.turnAway(sender, 'FULL')
        return
      }
      this.moved()
    }
    if (seatKey) this.seatKeys.set(userId, seatKey)
    if (moved) {
      this.seat(sender, userId)
      this.log.about('moved', userId, this.state.phase)
      sender.send(
        JSON.stringify({ type: 'SEAT_CLAIMED', name: moved.name, avatar: moved.avatar })
      )
      this.broadcast()
      return
    }
    // They still get a seat of their own.
    if (msg.seatCode) sender.send(JSON.stringify({ type: 'SEAT_CODE_INVALID' }))

    const existing = this.state.players[userId]
    const phase = this.state.phase
    if (Object.keys(this.state.players).length === 0) this.log.renew()
    this.log.about(existing ? 'back' : phase === 'lobby' ? 'join' : 'watching', userId, phase)

    if (phase === 'lobby') {
      this.cancelGraceForUser(userId)
      this.seat(sender, userId)
      if (!existing) {
        this.state.players[userId] = {
          id: userId,
          name,
          avatar,
          isImposter: false,
          hasVoted: false,
          votedFor: null,
          eliminated: false,
      role: null,
          isSpectator: false,
        }
        if (!this.state.players[this.state.hostId]) this.state.hostId = userId
      } else {
        existing.name = name
        existing.avatar = avatar
        existing.isSpectator = false
      }
      this.broadcast()
      return
    }

    if (existing) {
      this.cancelGraceForUser(userId)
      this.seat(sender, userId)
      existing.name = name
      existing.avatar = avatar
      this.broadcast()
      this.sendReceipt(sender, userId)
      return
    }

    this.seat(sender, userId)
    this.state.players[userId] = {
      id: userId,
      name,
      avatar,
      isImposter: false,
      hasVoted: false,
      votedFor: null,
      eliminated: false,
      role: null,
      isSpectator: true,
    }
    this.broadcast()
  }

  /**
   * Next clue cycle after host continues from reveal: optional new pack pair + new imposter.
   * Skip-vote return to clues does not call this (same words / imposter).
   */
  private rollNewPairAndImposterForClueCycle() {
    const ids = Object.keys(this.state.players).filter(
      (id) => !this.state.players[id]!.isSpectator
    )
    if (ids.length === 0) return

    const pack = getWordPack(this.state.wordPackId)
    const drawn = drawPair(this.pairsInPlay(), this.usedPairs)
    if (!drawn) return

    const [word, imposterWord] = drawn.pair
    this.markPlayed(pack.id, drawn.pair)
    this.dealRoles(ids)
    this.dealWords(word, imposterWord, { id: categoryFor(pack, word) })
  }

  private pairsInPlay() {
    return pairsAtLevel(getWordPack(this.state.wordPackId), this.state.gameSettings.wordLevel)
  }

  private pairsLeft() {
    return this.pairsInPlay().filter((p) => !this.usedPairs.includes(pairKey(p))).length
  }

  /** Note which pair is on the table. The host's own words (no pack) stay out of the deck. */
  private markPlayed(packId: string | null, pair: [string, string]) {
    this.state.pairPackId = packId
    this.state.pairRatings = {}
    if (packId === null) return
    // Every pair in play was used: start the deck again, other packs keep their place.
    if (this.pairsLeft() === 0) {
      const again = new Set(this.pairsInPlay().map(pairKey))
      this.usedPairs = this.usedPairs.filter((key) => !again.has(key))
    }
    const key = pairKey(pair)
    this.usedPairs = [...this.usedPairs.filter((k) => k !== key), key]
  }

  private ratePair(userId: string, rating: unknown) {
    const player = this.state.players[userId]
    if (this.state.phase !== 'reveal' || !this.state.pairPackId) return
    if (!player || player.isSpectator || !PAIR_RATINGS.includes(rating as PairRating)) return
    this.state.pairRatings[userId] = rating as PairRating
    this.broadcast()
  }

  /** Leaving the reveal: hand the host's browser signed counts to pass on to the database. */
  private async sendPairFeedback() {
    const secret = roundResultSecret(this.env)
    const { pairPackId, pairRatings, word, imposterWord, hostId, phase } = this.state
    const ratings = Object.values(pairRatings)
    if (phase !== 'reveal' || !secret || !pairPackId || ratings.length === 0) return
    this.state.pairRatings = {}
    const count = (rating: PairRating) => ratings.filter((r) => r === rating).length
    const receipt = await signPairFeedback(
      {
        kind: 'pair_feedback',
        receipt_id: crypto.randomUUID(),
        issued_at: Math.floor(Date.now() / 1000),
        pack_id: pairPackId,
        word,
        partner: imposterWord,
        easy: count('easy'),
        good: count('good'),
        hard: count('hard'),
      },
      secret
    )
    for (const conn of this.getConnections()) {
      if (this.connToUser.get(conn.id) !== hostId) continue
      conn.send(JSON.stringify({ type: 'PAIR_FEEDBACK', ...receipt }))
      break
    }
  }

  private dealRoles(ids: string[]) {
    this.state.imposterCount = imposterCountFor(ids.length, this.state.gameSettings.twoImposters)
    const imposters = pickImposters(ids, this.state.imposterCount)
    for (const id of ids) {
      this.state.players[id]!.isImposter =
        this.state.twist === null ? imposters.has(id) : this.state.twist === 'all_imposters'
    }

    const { roleDetective, roleJester, roleDecoy } = this.state.gameSettings
    const enabled: Role[] = []
    // Chaos rounds are dealt without roles: a role would give the twist away or make no sense.
    if (!this.state.twist && !isOff(this.env, 'special_modes')) {
      if (roleDetective) enabled.push('detective')
      if (roleJester) enabled.push('jester')
      if (roleDecoy) enabled.push('decoy')
    }
    const crew = ids.filter((id) => !this.state.players[id]!.isImposter)
    const roles = dealSpecialRoles(crew, enabled)
    for (const id of ids) this.state.players[id]!.role = roles.get(id) ?? null
    // Never point the detective at the decoy, who is not on their side.
    const innocent = crew.filter((id) => !['detective', 'decoy'].includes(roles.get(id) ?? ''))
    this.state.innocentId = [...roles.values()].includes('detective')
      ? ([...pickImposters(innocent, 1)][0] ?? null)
      : null
  }

  /** In category-only rounds the decoy is dropped, so it cannot leak. */
  private dealWords(word: string, imposterWord: string, category: Category | null) {
    const { categoryOnly } = this.state.gameSettings
    this.state.word = word
    this.state.imposterWord = categoryOnly ? '' : imposterWord
    this.state.category = categoryOnly ? category : null
  }

  startGame() {
    this.clearReady()
    this.startClean()
    this.predictions = {}
    for (const p of Object.values(this.state.players)) {
      p.isSpectator = false
    }
    const ids = Object.keys(this.state.players)
    if (ids.length === 0) return

    if (this.state.matchWinners.length > 0) this.startNewMatch()
    this.restoreSettings()
    if (this.state.wheelNext) {
      const { id } = this.state.wheelNext
      this.state.ownSettings = this.state.gameSettings
      this.state.gameSettings = { ...this.state.gameSettings, ...WHEEL[id] }
      this.state.wheelNow = id
    }
    this.state.wheelNext = null
    this.state.roundPoints = {}
    this.botClues.clear()
    this.clearVoteScheduling()
    this.clearTalk()
    this.state.voteEndsAt = null
    this.clearClueScheduling()
    this.clearGuess()

    let word: string
    let imposterWord: string
    let category: Category | null
    if (this.nextCustomPair) {
      word = this.nextCustomPair.word
      imposterWord = this.nextCustomPair.imposterWord
      category = this.nextCustomPair.category ?? null
      this.markPlayed(this.nextCustomPair.packId ?? null, [word, imposterWord])
      this.nextCustomPair = null
      this.state.hasCustomNextRound = false
    } else {
      const pack = getWordPack(this.state.wordPackId)
      const drawn = drawPair(this.pairsInPlay(), this.usedPairs)
      if (!drawn) return
      ;[word, imposterWord] = drawn.pair
      this.markPlayed(pack.id, drawn.pair)
      category = { id: categoryFor(pack, word) }
    }

    for (const id of ids) {
      const p = this.state.players[id]
      if (!p) continue
      p.hasVoted = false
      p.votedFor = null
    }
    this.state.twist = pickTwist({
      enabled: this.state.gameSettings.chaosRounds && !isOff(this.env, 'special_modes'),
      players: ids.length,
      normalRounds: this.normalRounds,
      roundsCompleted: this.state.stats.roundsCompleted,
    })
    this.normalRounds = this.state.twist ? 0 : this.normalRounds + 1
    this.dealRoles(ids)

    this.dealWords(word, imposterWord, category)
    this.state.votes = {}
    this.state.wagers = {}
    this.state.winner = null
    this.state.revealReason = null
    this.privateClues = {}
    this.state.revealedClues = {}
    this.state.suspicion = {}
    this.state.pointing = {}
    this.state.clueCycle = 1
    this.state.departedName = null
    this.voteCalls.clear()
    this.receipts.clear()
    this.roundStartPlayers = ids.length
    this.roundEvents = []
    this.state.replayLink = null
    this.enterClueWrite()
    this.broadcast()
  }

  /** The timeline keeps the vote that counted, not every change of mind before it. */
  private forgetVoteEvent(voterId: string) {
    const isOpening = (e: RoundEvent) => e.kind === 'phase' && e.phase === 'voting'
    const start = this.roundEvents.map(isOpening).lastIndexOf(true)
    this.roundEvents = this.roundEvents.filter(
      (e, i) => i < start || e.kind !== 'vote' || e.playerId !== voterId
    )
  }

  /** Back to undecided. Only while the vote is open; the last vote in closes it. */
  private clearVote(voterId: string | undefined) {
    const voter = this.state.players[voterId ?? '']
    if (this.state.phase !== 'voting' || !voter?.hasVoted) return
    delete this.state.votes[voter.id]
    delete this.state.wagers[voter.id]
    voter.hasVoted = false
    voter.votedFor = null
    this.forgetVoteEvent(voter.id)
    this.broadcast()
  }

  handleVote(voterId: string, targetId: string, wager?: unknown) {
    const rethinking = this.state.phase === 'defence'
    if (this.state.phase !== 'voting' && !rethinking) return
    const voter = this.state.players[voterId]
    if (!voter || voter.isSpectator) return
    if (targetId !== VOTE_SKIP) {
      const target = this.state.players[targetId]
      if (!target || target.isSpectator || targetId === voterId) return
    }

    if (rethinking) {
      const changes = this.voteChanges.get(voterId) ?? 0
      if (this.state.votes[voterId] === targetId || changes >= MAX_VOTE_CHANGES) return
      this.voteChanges.set(voterId, changes + 1)
    } else this.forgetVoteEvent(voterId)

    this.state.votes[voterId] = targetId
    delete this.state.wagers[voterId]
    if (this.state.gameSettings.wagers && targetId !== VOTE_SKIP) {
      const stake = clampWager(wager, this.state.scores[voterId] ?? 0)
      if (stake > 0) this.state.wagers[voterId] = stake
    }
    voter.hasVoted = true
    voter.votedFor = targetId
    this.logEvent({ kind: 'vote', playerId: voterId, targetId })

    if (rethinking) this.broadcast()
    else this.tryCompleteVotingIfReady()
  }

  private tryCompleteVotingIfReady() {
    const players = Object.values(this.state.players)
    const voters = players.filter((p) => !p.isSpectator)
    if (voters.length === 0) {
      this.broadcast()
      return
    }
    const allVoted = voters.every((p) => p.hasVoted)
    if (allVoted) this.resolveVotes()
    else this.broadcast()
  }

  resolveVotes() {
    this.clearVoteScheduling()
    this.state.voteEndsAt = null
    const voters = Object.values(this.state.players)
      .filter((p) => !p.isSpectator)
      .map((p) => ({ id: p.id, isImposter: p.isImposter }))
    const { defendantId, votes, gameSettings } = this.state
    const outcome = resolveVoteOutcome(voters, votes, Math.random, defendantId)
    if (outcome.kind === 'accused' && gameSettings.defence && !defendantId) {
      this.enterDefence(outcome.targetId)
      return
    }
    this.clearTalk()
    this.state.voteTied = outcome.kind === 'accused' && outcome.tied

    if (outcome.kind === 'empty_room') {
      this.broadcast()
      return
    }

    const accusedId = outcome.kind === 'accused' ? outcome.targetId : null
    if (this.state.twist === 'no_imposter' || (this.state.twist && accusedId)) {
      this.finishOffRecord('twist', accusedId)
      return
    }
    if (accusedId && this.state.players[accusedId]?.role === 'jester') {
      this.finishOffRecord('jester_won', accusedId)
      return
    }

    if (outcome.kind === 'skip_majority' || outcome.kind === 'no_accusation') {
      this.enterClueWriteAfterSkip()
      this.broadcast()
      return
    }

    if (!outcome.wasImposter) this.finishRound('imposter', 'wrong_accusation')
    else if (this.state.gameSettings.finalGuess) this.enterFinalGuess(outcome.targetId)
    else this.finishRound('crew', 'caught_imposter')
  }

  /** Neither side won (chaos round, or the jester did), so the crew/imposter record stays put. */
  private finishOffRecord(reason: 'twist' | 'jester_won', accusedId: string | null) {
    this.state.accusedId = accusedId
    this.state.winner = null
    this.state.revealReason = reason
    this.state.phase = 'reveal'
    this.logEvent({ kind: 'reveal', special: reason })
    if (reason === 'jester_won') this.awardPoints(reason)
    this.turnWheel()
    this.broadcast()
  }

  private awardPoints(reason: Parameters<typeof scoreRound>[0]['reason']) {
    const { votes, wagers, accusedId, scores } = this.state
    const players = Object.values(this.state.players)
    this.state.roundPoints = scoreRound({ reason, players, votes, wagers, accusedId })
    this.scorePredictions()
    for (const [id, points] of Object.entries(this.state.roundPoints)) {
      scores[id] = Math.max(0, (scores[id] ?? 0) + totalPoints(points))
      const mine = (this.state.tally[id] ??= { wins: 0, votes: 0 })
      if (points.win) mine.wins += 1
      if (points.vote) mine.votes += 1
    }
    this.state.roundsScored += 1
    const { matchTarget: target, seriesRounds } = this.state.gameSettings
    const table = this.standings()
    const best = table[0]?.points ?? 0
    const seriesOver = seriesRounds > 0 && this.state.roundsScored >= seriesRounds
    if (seriesOver || (target > 0 && best >= target)) {
      this.state.matchWinners = table.filter((s) => compareStandings(s, table[0]!) === 0)
    }
  }

  /** Seated players, best first. Only a series carries tie-breaks. */
  private standings(): Standing[] {
    return Object.values(this.state.players)
      .filter((p) => !p.isSpectator)
      .map((p) => ({
        id: p.id,
        name: p.name,
        points: this.state.scores[p.id] ?? 0,
        ...(this.state.gameSettings.seriesRounds > 0
          ? (this.state.tally[p.id] ?? { wins: 0, votes: 0 })
          : {}),
      }))
      .sort(compareStandings)
  }

  /** Called when a round ends, and once more if the host turns the result down. */
  private turnWheel(respun = false) {
    const own = this.state.ownSettings ?? this.state.gameSettings
    if (!own.wheel) return
    const players = Object.values(this.state.players).filter((p) => !p.isSpectator)
    // A finished match starts again from nothing, so nobody could stake.
    const anyPoints =
      this.state.matchWinners.length === 0 && players.some((p) => (this.state.scores[p.id] ?? 0) > 0)
    const not = [this.state.wheelNow, this.state.wheelNext?.id ?? null]
    const id = spinWheel({ ...own }, { players: players.length, anyPoints }, not)
    this.state.wheelNext = id && { id, respun }
  }

  /** Back to the room's own rules, forgetting any wheel round. */
  private restoreSettings() {
    if (this.state.ownSettings) this.state.gameSettings = this.state.ownSettings
    this.state.ownSettings = null
    this.state.wheelNow = null
  }

  /** Always on for family packs, otherwise a server setting. */
  private blocksRudeWords() {
    return this.state.publicTable !== null || profanityFilterEnabled(this.env) || getWordPack(this.state.wordPackId).family === true
  }

  private startNewMatch() {
    this.state.scores = {}
    this.state.tally = {}
    this.state.roundsScored = 0
    this.state.matchWinners = []
  }

  private enterFinalGuess(accusedId: string) {
    this.state.accusedId = accusedId
    this.state.guessEndsAt = Date.now() + FINAL_GUESS_SECONDS * 1000
    this.state.phase = 'final_guess'
    this.logEvent({ kind: 'phase', phase: 'final_guess' })
    this.scheduleGuessEnd()
    this.broadcast()
  }

  private scheduleGuessEnd() {
    if (this.guessTimer) clearTimeout(this.guessTimer)
    const ms = Math.max(0, (this.state.guessEndsAt ?? 0) - Date.now())
    this.guessTimer = this.later(() => this.settleGuess(null), ms)
  }

  private handleGuess(userId: string | undefined, raw: string) {
    if (this.state.phase !== 'final_guess' || !userId || userId !== this.state.accusedId) return
    const text = raw.trim().slice(0, WORD_MAX_LEN)
    if (text) this.settleGuess(text)
  }

  /** One guess decides it; null means time ran out. */
  private settleGuess(text: string | null) {
    if (this.state.phase !== 'final_guess') return
    const accused = this.state.players[this.state.accusedId ?? '']
    this.state.finalGuess = { name: accused?.name ?? '', text }
    this.logEvent({ kind: 'final_guess', playerId: accused?.id, clue: text ?? undefined })
    if (text !== null && isCorrectGuess(text, this.state.word)) {
      this.state.stats.steals += 1
      this.finishRound('imposter', 'imposter_stole')
    } else this.finishRound('crew', 'caught_imposter')
  }

  private clearGuess() {
    if (this.guessTimer) clearTimeout(this.guessTimer)
    this.guessTimer = null
    this.state.accusedId = null
    this.state.guessEndsAt = null
    this.state.finalGuess = null
  }

  private finishRound(
    winner: 'crew' | 'imposter',
    reason: 'caught_imposter' | 'wrong_accusation' | 'imposter_stole'
  ) {
    if (this.guessTimer) clearTimeout(this.guessTimer)
    this.guessTimer = null
    this.state.guessEndsAt = null
    this.state.winner = winner
    this.state.revealReason = reason
    this.state.phase = 'reveal'
    this.logEvent({ kind: 'reveal', winner })
    this.awardPoints(reason)
    this.turnWheel()

    if (winner === 'crew') this.state.stats.crewWins += 1
    else this.state.stats.imposterWins += 1
    this.state.stats.roundsCompleted += 1

    void this.persistMeta()
    this.broadcast()
    void this.issueReceipts()
  }

  private sendReceipt(conn: Connection, userId: string) {
    const receipt = this.receipts.get(userId)
    if (receipt && this.state.phase === 'reveal') {
      conn.send(JSON.stringify({ type: 'ROUND_RECEIPT', ...receipt }))
    }
  }

  /** Sign what really happened and give each player only their own result. */
  private async issueReceipts() {
    const secret = roundResultSecret(this.env)
    const { winner, votes, players, stats, gameSettings } = this.state
    if (!secret || !winner || this.isPractice()) return
    const clip = (s: string | undefined) => s?.trim().slice(0, 80) || null
    const active = Object.values(players).filter((p) => !p.isSpectator)
    const imposters = active.filter((p) => p.isImposter)
    const session = this.state.voteSession
    const results = active.map((p): RoundResult => {
      const vote = votes[p.id] ?? null
      const skipped = vote === VOTE_SKIP
      return {
        receipt_id: crypto.randomUUID(),
        issued_at: Math.floor(Date.now() / 1000),
        user_id: p.id,
        party_room_id: (this.name ?? '').slice(0, 120),
        round_index: this.state.round,
        winner,
        // The side they played for: the decoy wins and loses with the imposters.
        was_imposter: p.isImposter || p.role === 'decoy',
        voted_for: vote,
        reveal_reason: this.state.revealReason,
        was_host: p.id === this.state.hostId,
        player_count: active.length,
        word_pack_id: this.state.wordPackId,
        clue_cycle: this.state.clueCycle,
        max_clue_rounds: gameSettings.maxClueRounds,
        write_seconds: gameSettings.writeSeconds,
        vote_was_skip: skipped,
        imposter_player_id: imposters[0]?.id ?? null,
        imposter_display_name: clip(imposters.map((p) => p.name).join(' & ')),
        voted_target_name: vote && !skipped ? clip(players[vote]?.name) : null,
        room_crew_wins: stats.crewWins,
        room_imposter_wins: stats.imposterWins,
        room_rounds_completed: stats.roundsCompleted,
      }
    })
    const receipts = await signRoundResults(results, secret)
    // The table may have moved on while signing.
    if (this.state.phase !== 'reveal' || this.state.voteSession !== session) return
    this.receipts = receipts
    this.saveSnapshot()
    for (const conn of this.getConnections()) {
      const uid = this.connToUser.get(conn.id)
      if (uid) this.sendReceipt(conn, uid)
    }
  }

  /** Next non-spectator host in stable sorted player-id order (for rotate-host mode). */
  private rotateHostAmongEligible() {
    const ids = Object.values(this.state.players)
      .filter((p) => !p.isSpectator && !p.isBot)
      .map((p) => p.id)
    const next = nextRotatedHostId(ids, this.state.hostId)
    if (next) this.state.hostId = next
  }

  async nextRound() {
    void this.sendPairFeedback()
    this.state.round += 1
    if (this.state.gameSettings.rotateHostEachRound) {
      this.rotateHostAmongEligible()
    }
    await this.persistMeta()
    this.startGame()
  }

  /** Nothing about pauses, departures or the pack choice carries into the next round. */
  private startClean() {
    if (this.endPause()) this.restartGrace()
    this.state.pauseUsedMs = 0
    this.state.extendedIn = null
    this.state.gone = []
    if (this.state.nextPackId) this.state.wordPackId = this.state.nextPackId
    this.state.nextPackId = null
  }

  /** Back to a clean lobby: clear the round and the match, and stop the timers. */
  private resetRound() {
    this.clearReady()
    this.startClean()
    this.predictions = {}
    void this.sendPairFeedback()
    this.state.pairRatings = {}
    this.state.pairPackId = null
    const table = this.standings()
    if (table.some((s) => s.points > 0)) this.state.lastMatch = table
    this.clearTalk()
    this.restoreSettings()
    this.state.wheelNext = null
    this.startNewMatch()
    this.state.roundPoints = {}
    this.roundEvents = []
    this.state.replayLink = null
    this.voteCalls.clear()
    this.receipts.clear()
    this.roundStartPlayers = 0
    this.state.departedName = null
    this.clearGuess()
    this.clearVoteScheduling()
    this.state.voteEndsAt = null
    this.clearClueScheduling()
    this.privateClues = {}
    for (const p of Object.values(this.state.players)) {
      p.isImposter = false
      p.role = null
      p.hasVoted = false
      p.votedFor = null
      p.isSpectator = false
    }
    this.state.word = ''
    this.state.imposterWord = ''
    this.state.category = null
    this.state.twist = null
    this.state.mutator = null
    this.state.innocentId = null
    this.state.votes = {}
    this.state.wagers = {}
    this.state.winner = null
    this.state.clueEndsAt = null
    this.state.revealedClues = {}
    this.state.suspicion = {}
    this.state.pointing = {}
    this.state.clueCycle = 1
    this.state.revealReason = null
    this.state.voteSession = 0
    this.state.turnOrder = []
    this.state.currentTurnId = null
    this.state.phase = 'lobby'
  }

  backToLobby() {
    this.resetRound()
    this.broadcast()
  }

  endGame() {
    // Players stay seated: clients only send JOIN when a socket opens.
    this.resetRound()
    this.nextCustomPair = null
    this.state.hasCustomNextRound = false
    this.state.seers = {}
    this.state.round = 1
    void this.persistMeta()
    this.broadcast()
  }

  private cleanupVotesForDepartedUser(userId: string) {
    delete this.state.votes[userId]
    delete this.state.wagers[userId]
    for (const voterId of Object.keys({ ...this.state.votes })) {
      if (this.state.votes[voterId] === userId) {
        delete this.state.votes[voterId]
        delete this.state.wagers[voterId]
        const p = this.state.players[voterId]
        if (p) {
          p.hasVoted = false
          p.votedFor = null
        }
      }
    }
  }

  onClose(connection: Connection) {
    const userId = this.connToUser.get(connection.id)
    this.connToUser.delete(connection.id)
    this.joinRateByConn.delete(connection.id)
    this.addresses.delete(connection.id)
    this.messageCounts.delete(connection.id)
    this.strikes.delete(connection.id)
    this.denials.delete(connection.id)
    if (![...this.getConnections()].some((c) => c.id !== connection.id)) this.wakeups.set('forget', Date.now() + FORGET_MS)
    // Nobody at the table notices somebody at the door leaving.
    if (!userId) return

    {
      let stillConnected = false
      for (const u of this.connToUser.values()) {
        if (u === userId) {
          stillConnected = true
          break
        }
      }
      if (!stillConnected && this.state.players[userId]) {
        this.state.players[userId]!.ready = false
        this.stopWatchingReady(userId)
        // Only the host can restart the clock, so it cannot wait for them.
        if (userId === this.state.hostId) this.resume()
        this.scheduleDisconnectGrace(userId)
        this.log.about('lost', userId, this.state.phase)
      }
    }

    this.broadcast()
  }

  /** The code strangers would join with. Discord rooms have none and cannot be listed. */
  private publicCode(): string | null {
    return /^lobby-([A-Z0-9]{4,16})$/.exec(this.name ?? '')?.[1] ?? null
  }

  private listed = ''

  /** This table as the public list shows it, or null while it is private. */
  private listing(): PublicTable | null {
    const code = this.publicCode()
    const { publicTable } = this.state
    if (!code || !publicTable) return null
    const host = this.state.players[this.state.hostId]?.name ?? ''
    return {
      code,
      host: textFailsProfanityFilter(host) ? '' : host,
      players: Object.values(this.state.players).filter((p) => !p.isBot).length,
      packId: this.state.wordPackId,
      language: publicTable.language,
      playing: this.state.phase !== 'lobby',
    }
  }

  /** Keeps the public list in step with the room. Only calls when something changed, or to check in. */
  private updateListing(checkIn = false) {
    const code = this.publicCode()
    const tables = tableDirectory(this.env)
    if (!code || !tables) return
    // An empty table goes private, so whoever opens it next decides again.
    if (Object.values(this.state.players).every((p) => p.isBot)) this.state.publicTable = null
    const table = this.listing()
    const next = table ? JSON.stringify(table) : ''
    if (next === this.listed && !checkIn) return
    this.listed = next
    if (table) this.wakeups.set('list', Date.now() + REFRESH_MS)
    else this.wakeups.clear('list')
    // Without the list the game goes on; the next check-in tries again.
    Promise.resolve(tables.put(code, table))
      .then((kept) => {
        // Reported off the list: tell the table it is private now.
        if (table && !kept && this.state.publicTable) {
          this.state.publicTable = null
          this.broadcast()
        }
      })
      .catch(() => {})
  }

  /** Practice against bots is not a table. */
  private countSteps() {
    const { phase, winner, players, pairPackId } = this.state
    if (this.isPractice()) return
    const playing = Object.values(players).filter((p) => !p.isSpectator).length
    const steps = newSteps(this.tableCount, { phase, winner, players: playing, packId: pairPackId ?? null })
    // The uptime probe sits down too (scripts/probe.mjs), and is nobody.
    if (this.name !== 'uptime-probe' && !isOff(this.env, 'analytics')) sendSteps(this.env, steps, /^lobby-/.test(this.name ?? '') ? 'web' : 'discord', this.tableCount)
  }

  private lookForLog() {
    const { phase, round, pausedAt, players } = this.state
    const seated = Object.values(players).filter((p) => !p.isSpectator)
    this.log.look({
      phase,
      round,
      paused: pausedAt !== null,
      voted: seated.filter((p) => p.hasVoted).map((p) => p.id),
      wrote: Object.keys(this.privateClues),
      seats: seated.length,
    })
  }

  broadcast() {
    this.updateListing()
    this.lookForLog()
    this.countSteps()
    this.saveSnapshot()
    this.planBots()
    for (const conn of this.getConnections()) {
      const uid = this.connToUser.get(conn.id)
      conn.send(JSON.stringify(this.serializeForViewer(uid)))
    }
  }
}
