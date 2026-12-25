import type { Language } from '@/i18n/languages'

/** Server stores this in `votes` and `Player.votedFor` when the player votes to skip. */
export const VOTE_SKIP_VALUE = '__SKIP__' as const

export type Phase =
  | 'lobby'
  | 'clue_write'
  | 'clue_reveal'
  | 'discussion'
  | 'voting'
  | 'defence'
  | 'final_guess'
  | 'reveal'

import type { Reaction } from '@/lib/reactions'

/** Must match `WHEEL_IDS`, `PAIR_RATINGS`, `PHRASES_ABOUT` and `PHRASES` in server/src/game-rules.ts. */
export const WHEEL_IDS = [
  'twists',
  'quick',
  'oneShot',
  'category',
  'lastWords',
  'stakes',
  'double',
] as const
export type WheelId = (typeof WHEEL_IDS)[number]

export const PAIR_RATINGS = ['easy', 'good', 'hard'] as const
export type PairRating = (typeof PAIR_RATINGS)[number]

export const PHRASES_ABOUT = ['suspect', 'trust', 'explain'] as const
export const PHRASES_PLAIN = ['notMe', 'unsure', 'letsVote'] as const
export type Phrase = (typeof PHRASES_ABOUT)[number] | (typeof PHRASES_PLAIN)[number]

export interface RoomStats {
  roundsCompleted: number
  crewWins: number
  imposterWins: number
  /** Rounds a caught imposter stole; also counted in imposterWins. */
  steals: number
}

export interface GameSettings {
  /** Seconds each player has to submit a clue word. */
  writeSeconds: number
  /** Clue write → reveal cycles before host Continue can force voting (last cycle). */
  maxClueRounds: number
  /** Seconds before non-voters auto-submit skip (voting phase). */
  voteSeconds: number
  /**
   * When true, each new clue cycle (after host continues from clue reveal) draws a new random
   * pair from the lobby word pack and re-picks the imposter. First cycle still uses custom or
   * initial random pair from game start. Skip-majority return to clues keeps the same pair.
   */
  newWordPairEachClueCycle: boolean
  /**
   * When true, pressing **Next round** on the reveal screen moves host to the next non-spectator
   * (stable alphabetical order by player id) before starting the new game.
   */
  rotateHostEachRound: boolean
  /** One player at a time writes a clue, in a stable order. Default off. */
  strictTurnOrder: boolean
  /** Two imposters when at least TWO_IMPOSTER_MIN_PLAYERS start the round. Default off. */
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
  /** Scored rounds in a series; 0 is no series. */
  seriesRounds: number
  /** Talk before each vote, in seconds; 0 is off. */
  discussionSeconds: number
  wordLevel: WordLevel
  /** The accused may defend themself before votes lock. */
  defence: boolean
  /** Spin for a surprise rule between rounds. */
  wheel: boolean
}

export type RoundPoints = { win?: number; vote?: number; guess?: number; wager?: number }
export type Standing = { id: string; name: string; points: number; wins?: number; votes?: number }

/** An extra rule for one clue round. */
export type ClueMutator =
  | { kind: 'banned_letter' | 'starts_with' | 'rhyme'; value: string }
  | { kind: 'emoji' }

/** Special crew seats (rules in docs/GAME_MODES.md). */
export type Role = 'detective' | 'jester' | 'decoy'

/** A pack category id (`categories.*`), or words the host typed. */
export type Category = { id: string } | { text: string }

/** `imposter_left` and `too_few_players` void the round: no winner, no stats. */
export type WordLevel = 'any' | 'easy' | 'hard'

export type RoundReceipt = { payload: string; signature: string }

export type RevealReason =
  | 'wrong_accusation'
  | 'caught_imposter'
  | 'imposter_stole'
  | 'twist'
  | 'jester_won'
  | 'imposter_left'
  | 'too_few_players'
  | null

export interface Player {
  id: string
  name: string
  avatar: string
  isImposter: boolean
  hasVoted: boolean
  /** Target player id, `VOTE_SKIP_VALUE` when skipping, or null. */
  votedFor: string | null
  eliminated: boolean
  /** Special role. Before reveal you only ever see your own. */
  role?: Role | null
  /** Mid-round join: watches play; next lobby or round includes them as a full player. */
  isSpectator?: boolean
  isBot?: boolean
  /** Lobby only. */
  ready?: boolean
  /** The host hides their clues, phrases and last words. */
  muted?: boolean
  /** Connection lost: when the seat is given up. */
  awayUntil?: number
}

/** What a host did, shown to the whole table. */
export interface ModEntry {
  id: number
  kind: 'host' | 'kick' | 'ban' | 'mute' | 'unmute'
  by: string
  name: string
}

/** Moves this seat to another device. Works once, until it expires. */
export interface SeatCode {
  code: string
  expiresAt: number
}

/** One entry in the reveal-only round timeline (server event log). */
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

export interface GameState {
  phase: Phase
  /** Newest last. */
  modLog?: ModEntry[]
  /** Set while the host has paused. Countdowns are measured from here. */
  pausedAt?: number | null
  pauseEndsAt?: number | null
  canPause?: boolean
  canExtend?: boolean
  /** Dropped out of this round and lost their seat. */
  gone?: { id: string; name: string }[]
  /** Pack picked at reveal for the next round. */
  nextPackId?: string | null
  /** The table's own settings while the wheel lends it a rule. */
  ownSettings?: GameSettings | null
  invitePreview?: boolean
  /** On the public list, where anyone can find it. */
  publicTable?: { language: Language } | null
  /** Reveal only: this round's shared replay, and who shared it. */
  replayLink?: { id: string; by: string; expiresAt: number } | null
  /** Spectators' record of spotting the imposter, by player id. */
  seers?: Record<string, { name: string; right: number; total: number }>
  /** At reveal: who each spectator suspected. */
  predictions?: Record<string, string>
  /** Before reveal: this spectator's own suspect. */
  myPrediction?: string
  /** clue_write only: clues already read out this round. */
  earlierClues?: string[]
  players: Record<string, Player>
  hostId: string
  word: string
  imposterWord: string
  /** Category-only rounds: sent to imposters, and to everyone at reveal. */
  category?: Category | null
  /** During voting only this viewer's own ballot; everyone's at reveal. */
  votes: Record<string, string>
  round: number
  winner: 'crew' | 'imposter' | null
  /** Server deadline for clue submissions (clue_write only). */
  clueEndsAt: number | null
  /** Server deadline for casting votes (voting only); absent voters auto-skip. */
  voteEndsAt: number | null
  stats: RoomStats
  /** True when the host locked in a custom word pair for the next start. */
  hasCustomNextRound: boolean
  /**
   * Lobby only, **host connection only**: preview of the locked-in next pair (paste / random pack / apply).
   * Omitted for non-hosts so guests cannot read the words before start.
   */
  nextRoundWords?: { word: string; imposterWord: string; category?: Category | null }
  /** Curated pack used when there is no custom pair for the next round. */
  wordPackId: string
  gameSettings: GameSettings
  /** 1-based clue cycle within the current game (same word pair / imposter until NEXT_ROUND). */
  clueCycle: number
  /** Submitted clues after reveal (full map); empty during clue_write in broadcast. */
  revealedClues: Record<string, string>
  /** Suspicion marks per player id (clue_reveal+; unlimited bumps). */
  suspicion: Record<string, number>
  /** Who each player last put a mark on (accuser id to target id). Absent from older servers. */
  pointing?: Record<string, string>
  /** Why the round ended (reveal phase). */
  revealReason: RevealReason
  /** Bumps when a new voting session starts. */
  voteSession: number
  /**
   * Server-driven: when true, clues must be letters only (Unicode `\p{L}`), no hyphens/digits/etc.
   * Omitted on very old servers; treat as lenient client-side if missing.
   */
  clueStrictWord?: boolean
  /**
   * Personalized: during clue_write, only this connection’s submitted clue (if any).
   * Omitted in other phases.
   */
  myClue?: string | null
  /** During clue_write, whether each player has submitted (no text). */
  cluesSubmitted?: Record<string, boolean>
  /**
   * Ordered round timeline (phases, clues, call-vote, votes, timeouts).
   * Only present in the `reveal` phase; absent from every earlier message.
   */
  roundTimeline?: RoundEvent[]
  /** Strict turn order only: deterministic clue order for this cycle. */
  turnOrder?: string[]
  /** Strict turn order only: whose clue turn it is. */
  currentTurnId?: string | null
  /** Reveal only: the room signs results, so wait for this player's receipt before saving. */
  signedResults?: boolean
  /** The seat this socket holds, or null when it was refused or has not joined. */
  viewerId?: string | null
  /** Imposters dealt this round (1 or 2). Who they are stays secret until reveal. */
  imposterCount?: number
  /** Reveal only: this was a chaos round. */
  twist?: 'no_imposter' | 'all_imposters' | null
  /** Match points by player id. */
  scores?: Record<string, number>
  /** Reveal only: what this round was worth. */
  roundPoints?: Record<string, RoundPoints>
  /** Your own stake while voting; everyone's at reveal. */
  wagers?: Record<string, number>
  /** Set when the match is over. */
  /** Deadline of the discussion or the defence. */
  talkEndsAt?: number | null
  speakingOrder?: string[]
  phrases?: { playerId: string; phrase: Phrase; targetId?: string }[]
  defendantId?: string | null
  /** Null until the defendant has spoken; empty when they said nothing. */
  defenceText?: string | null
  /** Lobby only: pack pairs this room has not played yet. */
  pairsLeft?: number
  pairPackId?: string | null
  pairRatings?: Record<string, PairRating>
  wheelNext?: { id: WheelId; respun: boolean } | null
  wheelNow?: WheelId | null
  /** The accusation was a tie, settled at random. */
  voteTied?: boolean
  matchWinners?: Standing[]
  roundsScored?: number
  tally?: Record<string, { wins: number; votes: number }>
  /** Final table of the previous match. */
  lastMatch?: Standing[]
  /** Extra rule for this clue round. */
  mutator?: ClueMutator | null
  /** Detective only until reveal: someone who is not an imposter. */
  innocentId?: string | null
  /** The caught imposter who is guessing (final_guess on). */
  accusedId?: string | null
  guessEndsAt?: number | null
  /** This round's guess; null text means time ran out. */
  finalGuess?: { name: string; text: string | null } | null
  /** Name of the player whose exit voided the round. */
  departedName?: string | null
  /** What the server speaks. Higher than ours means this page is out of date. */
  protocol?: number
  /** This table's reference in the server's log. Says nothing about anybody. */
  trace?: string
}

export type ClientMessage =
  | {
      type: 'JOIN'
      userId: string
      name: string
      avatar: string
      /** Required when Partykit `JOIN_VERIFY` is enabled */
      accessToken?: string
      /** Short-lived JWT from Worker when Partykit `JOIN_JWT_REQUIRED` is enabled */
      partyJwt?: string
      /** This browser's secret for its seat; the id alone is public to the table. */
      seatKey?: string
      /** Takes over the seat that made this code. */
      seatCode?: string
      /** `PROTOCOL` in `src/lib/protocol.ts`. */
      protocol: number
    }
  /** Host only, in phases with a clock. Restarts by itself after five minutes a round. */
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  /** Host only: 30 more seconds, once per phase. */
  | { type: 'EXTEND_CLOCK' }
  /** Host only: may invite links show the host's name and the player count? */
  /** Anybody who played, at reveal. The sharer or the host can take it down while the table is still there. */
  | { type: 'SHARE_REPLAY' }
  | { type: 'UNSHARE_REPLAY' }
  | { type: 'REACT'; reaction: Reaction }
  | { type: 'SET_INVITE_PREVIEW'; on: boolean }
  /** Host, lobby: put the table on the public list. Taking it off works in any phase. */
  | { type: 'SET_PUBLIC_TABLE'; on: boolean; language?: Language }
  | { type: 'REPORT_PLAYER'; targetId: string; reason: 'names' | 'chat' | 'other' }
  /** Spectators only, before anyone is caught. Can be changed. */
  | { type: 'PREDICT'; targetId: string }
  /** Take your vote back while voting is open. */
  | { type: 'CLEAR_VOTE' }
  /** Lobby only. */
  | { type: 'SET_READY'; ready: boolean }
  /** Keeps a ready player from counting as away. */
  | { type: 'ACTIVE' }
  /** Host only, on another person at the table. */
  | {
      type: 'TRANSFER_HOST' | 'KICK_PLAYER' | 'BAN_PLAYER' | 'MUTE_PLAYER'
      targetId: string
    }
  | { type: 'GET_SEAT_CODE' }
  | { type: 'START_GAME' }
  | { type: 'ADD_BOT' }
  | { type: 'REMOVE_BOT'; targetId: string }
  | { type: 'CAST_VOTE'; skip?: boolean; targetId?: string; wager?: number }
  /** Caught imposter only, final_guess: one shot at the crew word. */
  | { type: 'SUBMIT_GUESS'; text: string }
  | { type: 'NEXT_ROUND' }
  | { type: 'BACK_TO_LOBBY' }
  | { type: 'END_GAME' }
  /** Host only, lobby only — words for the next round (1–40 chars each, must differ). */
  | { type: 'SET_NEXT_WORDS'; word: string; imposterWord: string; category?: string }
  /** Host only — clear custom words and use random pairs again. */
  | { type: 'CLEAR_NEXT_WORDS' }
  /** Host only, lobby — which pack supplies random pairs and “roll from pack”. */
  | { type: 'SET_WORD_PACK'; packId: string }
  /** Host only, lobby — pick a random pair from the current pack as next custom words. */
  | { type: 'ROLL_PACK_PAIR' }
  /** Host only, lobby — clue timer length and cycles before final Continue → voting. */
  | {
      type: 'SET_GAME_SETTINGS'
      writeSeconds?: number
      maxClueRounds?: number
      voteSeconds?: number
      newWordPairEachClueCycle?: boolean
      rotateHostEachRound?: boolean
      strictTurnOrder?: boolean
      twoImposters?: boolean
      finalGuess?: boolean
      categoryOnly?: boolean
      chaosRounds?: boolean
      roleDetective?: boolean
      roleJester?: boolean
      roleDecoy?: boolean
      clueMutators?: boolean
      wagers?: boolean
      matchTarget?: number
      seriesRounds?: number
      discussionSeconds?: number
      wordLevel?: WordLevel
      defence?: boolean
      wheel?: boolean
    }
  /** Discussion: a ready-made line, some about another player. */
  | { type: 'SAY'; phrase: Phrase; targetId?: string }
  /** Host only, once per spin: turn the wheel's result down. */
  | { type: 'RESPIN_WHEEL' }
  /** At reveal, pack pairs only. Can be changed until the next round. */
  | { type: 'RATE_PAIR'; rating: PairRating }
  /** Defendant only: one statement; empty says nothing. */
  | { type: 'DEFEND'; text: string }
  /** Non-spectator, clue_write — one submission per cycle (overwrite until deadline). */
  | { type: 'SUBMIT_CLUE'; text: string }
  /** Non-spectator, clue_reveal — increment suspicion on someone else’s clue. */
  | { type: 'BUMP_SUSPICION'; targetId: string }
  /** Host only — after clue_reveal: next clue cycle or go to voting on last cycle. */
  | { type: 'CONTINUE_CLUE_REVEAL' }
  /** Any player — open voting. During clue_write the caller must have submitted; twice per round. */
  | { type: 'CALL_VOTE' }
  /** Non-spectator, clue_reveal — remove one suspicion mark from a target (min 0). */
  | { type: 'REDUCE_SUSPICION'; targetId: string }

/** Must match `server/src/game-rules.ts`. */
export const TWO_IMPOSTER_MIN_PLAYERS = 7
