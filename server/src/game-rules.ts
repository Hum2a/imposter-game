/** Pure round rules shared by the PartyKit room. No I/O, so tests can pin them down. */

export const VOTE_SKIP = '__SKIP__'

export const WORD_MAX_LEN = 40
export const WORD_MIN_LEN = 1

/** Fun table size. Solo still starts so a host can try the flow. */
export const RECOMMENDED_MIN_PLAYERS = 3

/** Two imposters need a table this big; smaller tables play with one. */
export const TWO_IMPOSTER_MIN_PLAYERS = 7

export function imposterCountFor(playerCount: number, twoImposters: boolean): number {
  return twoImposters && playerCount >= TWO_IMPOSTER_MIN_PLAYERS ? 2 : 1
}

/** Special crew seats. Detective: told one non-imposter. Jester: wins if voted out. Decoy: wins with the imposters. */
export type Role = 'detective' | 'jester' | 'decoy'

/** Ordinary crew that must remain, so roles never take over a small table. */
const MIN_PLAIN_CREW = 2

export function dealSpecialRoles(
  crewIds: string[],
  enabled: Role[],
  random: () => number = Math.random
): Map<string, Role> {
  const count = Math.min(enabled.length, Math.max(0, crewIds.length - MIN_PLAIN_CREW))
  const roles = [...pickImposters(enabled, count, random)] as Role[]
  const seats = [...pickImposters(crewIds, count, random)]
  return new Map(seats.map((id, i) => [id, roles[i]!]))
}

/** Points that end a match; 0 plays on forever. */
export const MATCH_TARGETS = [0, 5, 10, 15, 20]
/** Scored rounds in a series; 0 is no series. */
export const SERIES_ROUNDS = [0, 3, 5, 7, 10]
export const MAX_WAGER = 3
/** Length of the optional talk before a vote; 0 goes straight to voting. */
export const DISCUSSION_SECONDS = [0, 30, 60, 90, 120]

/** Ready-made lines for talking without voice. The first three are about another player. */
export const PHRASES_ABOUT = ['suspect', 'trust', 'explain'] as const
export const PHRASES = [...PHRASES_ABOUT, 'notMe', 'unsure', 'letsVote'] as const
export type Phrase = (typeof PHRASES)[number]

/** What the wheel can change, for one round only. Ids are translated by the client (`wheel.*`). */
export const WHEEL = {
  twists: { clueMutators: true },
  quick: { writeSeconds: 10 },
  oneShot: { maxClueRounds: 1 },
  category: { categoryOnly: true },
  lastWords: { defence: true },
  stakes: { wagers: true },
  double: { twoImposters: true },
} as const
export type WheelId = keyof typeof WHEEL
export const WHEEL_IDS = Object.keys(WHEEL) as WheelId[]

/** A result that would change something at this table, and is not one of `not`. */
export function spinWheel(
  settings: Record<string, unknown>,
  table: { players: number; anyPoints: boolean },
  not: readonly (WheelId | null)[],
  random: () => number = Math.random
): WheelId | null {
  const options = WHEEL_IDS.filter((id) => {
    if (id === 'double' && table.players < TWO_IMPOSTER_MIN_PLAYERS) return false
    if (id === 'stakes' && !table.anyPoints) return false
    return Object.entries(WHEEL[id]).some(([key, value]) => settings[key] !== value)
  })
  const fresh = options.filter((id) => !not.includes(id))
  const from = fresh.length > 0 ? fresh : options
  return from[Math.floor(random() * from.length)] ?? null
}

export const DEFENCE_MAX_LENGTH = 80
/** The accused gets this long to speak, then the table gets this long to rethink. Once per vote. */
export const DEFENCE_SPEAK_SECONDS = 15
export const DEFENCE_RETHINK_SECONDS = 10
/** Changed minds per player during a defence. */
export const MAX_VOTE_CHANGES = 3
/** How long a caught imposter has to name the crew word. */
export const FINAL_GUESS_SECONDS = 20
/** Each player may call this many votes per round, so one player cannot loop the table. */
export const MAX_VOTE_CALLS_PER_ROUND = 2

/** A defence on one line, or null when it says the speaker's own word. */
export function cleanDefence(raw: string, ownWord: string): string | null {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, DEFENCE_MAX_LENGTH).trim()
  const plain = (s: string) =>
    s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  return ownWord && plain(text).includes(plain(ownWord)) ? null : text
}

export type Standing = {
  id: string
  name: string
  points: number
  /** Series tie-breaks: rounds won, then votes that hit an imposter. */
  wins?: number
  votes?: number
}

/** Best first; 0 is a true tie. */
export const compareStandings = (a: Standing, b: Standing) =>
  b.points - a.points || (b.wins ?? 0) - (a.wins ?? 0) || (b.votes ?? 0) - (a.votes ?? 0)

/** What one player earned in one round. Zero parts are left out. */
export type RoundPoints = { win?: number; vote?: number; guess?: number; wager?: number }

export const totalPoints = (p: RoundPoints) =>
  (p.win ?? 0) + (p.vote ?? 0) + (p.guess ?? 0) + (p.wager ?? 0)

/** A stake is a whole number of points the voter already has; anything else is no stake. */
export function clampWager(raw: unknown, balance: number): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) return 0
  return Math.max(0, Math.min(raw, MAX_WAGER, balance))
}

/**
 * Points for a finished round (table in docs/GAME_MODES.md). Chaos and
 * abandoned rounds never get here. When the jester wins, stakes are returned.
 */
export function scoreRound(round: {
  reason: 'caught_imposter' | 'wrong_accusation' | 'imposter_stole' | 'jester_won'
  players: { id: string; isImposter: boolean; isSpectator?: boolean; role?: Role | null }[]
  votes: Record<string, string>
  wagers: Record<string, number>
  accusedId: string | null
}): Record<string, RoundPoints> {
  const { reason, votes, wagers, accusedId } = round
  const players = round.players.filter((p) => !p.isSpectator)
  const imposters = new Set(players.filter((p) => p.isImposter).map((p) => p.id))
  const points: Record<string, RoundPoints> = {}
  for (const p of players) {
    const mine: RoundPoints = {}
    const imposterSide = p.isImposter || p.role === 'decoy'
    if (reason === 'jester_won') {
      if (p.role === 'jester') mine.win = 3
    } else {
      const votedImposter = imposters.has(votes[p.id] ?? '')
      if (reason === 'caught_imposter' && !imposterSide && p.role !== 'jester') mine.win = 2
      if (reason === 'wrong_accusation' && imposterSide) mine.win = 3
      if (reason === 'imposter_stole' && imposterSide) mine.win = 2
      if (reason === 'imposter_stole' && p.id === accusedId) mine.guess = 1
      if (!imposterSide && votedImposter) mine.vote = 1
      const stake = wagers[p.id] ?? 0
      if (stake > 0) {
        const paid = imposterSide ? reason === 'wrong_accusation' : votedImposter
        mine.wager = paid ? stake : -stake
      }
    }
    if (Object.keys(mine).length > 0) points[p.id] = mine
  }
  return points
}

/** Secret until reveal: nobody is the imposter, or everybody is. */
export type Twist = 'no_imposter' | 'all_imposters'

/** Normal rounds that must be dealt before a twist, from the start and after each one. */
export const TWIST_MIN_GAP = 3
const TWIST_CHANCE = 0.25

export function pickTwist(
  table: { enabled: boolean; players: number; normalRounds: number; roundsCompleted: number },
  random: () => number = Math.random
): Twist | null {
  if (!table.enabled || table.players < RECOMMENDED_MIN_PLAYERS) return null
  if (table.normalRounds < TWIST_MIN_GAP || table.roundsCompleted < 1) return null
  const roll = random()
  if (roll >= TWIST_CHANCE) return null
  return roll < TWIST_CHANCE / 2 ? 'no_imposter' : 'all_imposters'
}

/** `count` different ids, each equally likely. */
export function pickImposters(
  ids: string[],
  count: number,
  random: () => number = Math.random
): Set<string> {
  const pool = [...ids]
  const picked = new Set<string>()
  while (picked.size < count && pool.length > 0) {
    const [id] = pool.splice(Math.floor(random() * pool.length), 1)
    picked.add(id!)
  }
  return picked
}

/** Case, accents, spaces, punctuation and a leading English article do not matter in a guess. */
function normalizeGuess(raw: string): string {
  const base = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
  const bare = base.replace(/^(the|an|a)\s+/, '').replace(/[^\p{L}\p{M}\p{N}]/gu, '')
  return bare || base
}

export function isCorrectGuess(guess: string, word: string): boolean {
  const g = normalizeGuess(guess)
  return g.length > 0 && g === normalizeGuess(word)
}

const STRICT_CLUE_LETTERS_ONLY = /^[\p{L}]+$/u

export type ClueValidation =
  | { ok: string }
  | { err: 'INVALID_CLUE' | 'CLUE_STRICT_REJECTED' | 'CLUE_MUTATOR_REJECTED' }

/** A pack category id, or words the host typed. */
export type Category = { id: string } | { text: string }

export type NextRoundWords = {
  word: string
  imposterWord: string
  category?: Category | null
  /** The pack it was rolled from; missing for the host's own words. */
  packId?: string
}

export const PAIR_RATINGS = ['easy', 'good', 'hard'] as const
export type PairRating = (typeof PAIR_RATINGS)[number]

export type VotePlayer = { id: string; isImposter: boolean }

export type VoteResolution =
  | { kind: 'empty_room' }
  | { kind: 'skip_majority' }
  | { kind: 'no_accusation' }
  /** Nobody left with a countable vote for a real player (votes wiped or only invalid targets). */
  | {
      kind: 'accused'
      targetId: string
      wasImposter: boolean
      tied: boolean
    }

export function isStrictMajoritySkip(skipCount: number, voterCount: number): boolean {
  return voterCount > 0 && skipCount * 2 > voterCount
}

/**
 * Strict majority of eligible voters chose skip → back to clues, same words.
 * Otherwise the plurality target is accused. Ties break with `random` in [0, 1),
 * unless `standing`, the player who already stood accused, is still level at the top.
 * If every vote is missing or not a player, the round does **not** reveal (that used to spoil the imposter).
 */
export function resolveVoteOutcome(
  voters: VotePlayer[],
  votes: Record<string, string | undefined>,
  random: () => number = Math.random,
  standing: string | null = null
): VoteResolution {
  const n = voters.length
  if (n === 0) return { kind: 'empty_room' }

  const skipCount = voters.filter((p) => votes[p.id] === VOTE_SKIP).length
  if (isStrictMajoritySkip(skipCount, n)) return { kind: 'skip_majority' }

  const tally: Record<string, number> = {}
  for (const voter of voters) {
    const target = votes[voter.id]
    if (target && target !== VOTE_SKIP) {
      tally[target] = (tally[target] ?? 0) + 1
    }
  }

  const entries = Object.entries(tally).sort((a, b) => b[1] - a[1])
  if (entries.length === 0) return { kind: 'no_accusation' }

  const topCount = entries[0]![1]
  const tied = entries
    .filter(([, count]) => count === topCount)
    .map(([id]) => id)
    .sort()
  const roll = random()
  const safe = Number.isFinite(roll) ? Math.min(Math.max(roll, 0), 0.999999999) : 0
  const targetId =
    standing && tied.includes(standing) ? standing : tied[Math.floor(safe * tied.length)]!
  const wasImposter = voters.some((p) => p.id === targetId && p.isImposter)
  return { kind: 'accused', targetId, wasImposter, tied: tied.length > 1 }
}

/** Next non-spectator host in stable sorted id order. Null when rotation cannot move. */
export function nextRotatedHostId(playerIds: string[], currentHostId: string): string | null {
  const ids = [...new Set(playerIds)].sort()
  if (ids.length < 2) return null
  const cur = ids.indexOf(currentHostId)
  const idx = cur < 0 ? 0 : (cur + 1) % ids.length
  return ids[idx]!
}

export function normalizeWordPair(rawWord: string, rawImposter: string): NextRoundWords | null {
  const word = rawWord.trim().slice(0, WORD_MAX_LEN)
  const imposterWord = rawImposter.trim().slice(0, WORD_MAX_LEN)
  if (word.length < WORD_MIN_LEN || imposterWord.length < WORD_MIN_LEN) return null
  if (word.toLowerCase() === imposterWord.toLowerCase()) return null
  return { word, imposterWord }
}

export type SecretPlayer = {
  id: string
  isImposter: boolean
  isSpectator?: boolean
  role?: Role | null
}

/**
 * Each socket gets only that player's role and word.
 * Both words and every `isImposter` flag are public only in `reveal`.
 * Spectators and unknown connections get neither secret until then.
 * The returned players are copies; the input map is left alone.
 */
export function redactSecretsForViewer<P extends SecretPlayer>(
  phase: string,
  word: string,
  imposterWord: string,
  players: Record<string, P>,
  viewerId: string | undefined,
): { word: string; imposterWord: string; players: Record<string, P> } {
  const cloned: Record<string, P> = {}
  for (const [id, player] of Object.entries(players)) {
    cloned[id] = { ...player }
  }
  if (phase === 'reveal') {
    return { word, imposterWord, players: cloned }
  }

  const viewer = viewerId ? cloned[viewerId] : undefined
  const viewerIsImposter = Boolean(viewer && !viewer.isSpectator && viewer.isImposter)
  for (const player of Object.values(cloned)) {
    if (player.id !== viewerId) {
      player.isImposter = false
      if (player.role) player.role = null
    }
  }
  if (!viewer || viewer.isSpectator) {
    if (viewer) viewer.isImposter = false
    return { word: '', imposterWord: '', players: cloned }
  }
  if (viewerIsImposter) {
    return { word: '', imposterWord, players: cloned }
  }
  return { word, imposterWord: '', players: cloned }
}

/** An extra rule for one clue round, shown to everyone before they write. */
export type ClueMutator =
  | { kind: 'banned_letter'; value: string }
  | { kind: 'starts_with'; value: string }
  | { kind: 'rhyme'; value: string }
  | { kind: 'emoji' }

const MUTATOR_KINDS = ['banned_letter', 'starts_with', 'rhyme', 'emoji'] as const
/** Common letters, so a ban bites and a first letter is still easy. */
const BANNED_LETTERS = 'aeiostrn'
const FIRST_LETTERS = 'abcdfglmprst'
const RHYMES = ['light', 'cake', 'ball', 'day', 'tree', 'snow', 'ring', 'boat']

/** Never the same kind twice in a row. */
export function pickClueMutator(
  previous: ClueMutator | null,
  random: () => number = Math.random
): ClueMutator {
  const from = <T>(items: ArrayLike<T>) => items[Math.floor(random() * items.length)]!
  const kind = from(MUTATOR_KINDS.filter((k) => k !== previous?.kind))
  if (kind === 'emoji') return { kind }
  const values = { banned_letter: BANNED_LETTERS, starts_with: FIRST_LETTERS, rhyme: RHYMES }
  return { kind, value: from<string>(values[kind]) }
}

const EMOJI_ONLY =
  /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\uFE0F|\u200D)+$/u
const HAS_EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u

/** Rhymes cannot be checked reliably, so the table judges those. */
function followsMutator(clue: string, mutator: ClueMutator): boolean {
  // Accents do not dodge a rule: é counts as e.
  const plain = clue.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  if (mutator.kind === 'banned_letter') return !plain.includes(mutator.value)
  if (mutator.kind === 'starts_with') return plain.startsWith(mutator.value)
  if (mutator.kind === 'emoji') return EMOJI_ONLY.test(clue) && HAS_EMOJI.test(clue)
  return true
}

export function validateClueText(
  raw: string,
  strictLettersOnly: boolean,
  mutator: ClueMutator | null = null
): ClueValidation {
  const t = raw.trim().slice(0, WORD_MAX_LEN)
  if (t.length < WORD_MIN_LEN || /\s/.test(t)) return { err: 'INVALID_CLUE' }
  // Emoji rounds skip the letters-only rule on purpose; both could never pass.
  if (strictLettersOnly && mutator?.kind !== 'emoji' && !STRICT_CLUE_LETTERS_ONLY.test(t)) {
    return { err: 'CLUE_STRICT_REJECTED' }
  }
  if (mutator && !followsMutator(t, mutator)) return { err: 'CLUE_MUTATOR_REJECTED' }
  return { ok: t }
}

/**
 * Strict turn order for clue writing: deterministic (sorted player id, like
 * host rotation), non-spectators only. Pure so ordering/skip rules are
 * unit-testable without the room.
 */
export function clueTurnOrder(
  players: Record<string, { id: string; isSpectator?: boolean }>
): string[] {
  return Object.values(players)
    .filter((p) => !p.isSpectator)
    .map((p) => p.id)
    .sort()
}

/**
 * Next player in `order` who still owes a clue: skips anyone already in
 * `done`, no longer in `players` (disconnected past grace / removed), or
 * spectating. Returns null when everyone has had their turn.
 */
export function nextClueTurnId(
  order: string[],
  done: ReadonlySet<string> | Record<string, string>,
  players: Record<string, { id: string; isSpectator?: boolean }>
): string | null {
  const isDone = (id: string) =>
    done instanceof Set ? done.has(id) : Object.prototype.hasOwnProperty.call(done, id)
  for (const id of order) {
    const player = players[id]
    if (!player || player.isSpectator) continue
    if (isDone(id)) continue
    return id
  }
  return null
}

/** Quick reactions. A fixed set, so nothing rude can be sent. */
export const REACTIONS = ['laugh', 'shock', 'think', 'eyes', 'clap', 'liar', 'nice', 'sure', 'bold', 'oops'] as const
export const REACTIONS_PER_WINDOW = 5
export const REACTION_WINDOW_MS = 6_000
