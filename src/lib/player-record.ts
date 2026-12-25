/** The little we need to know about one finished round. Short names: this is also what a shared profile sends. */
export type RoundFact = {
  /** Won. */
  w: boolean
  /** Played for the imposters. */
  i: boolean
  /** What their vote did. */
  v: 'right' | 'wrong' | 'skip' | 'none'
  /** People at the table. */
  n: number
  /** How it ended. */
  r: string | null
  /** Ran the table. */
  h: boolean
  /** Word pack. */
  k: string | null
}

export type PlayerRecord = {
  rounds: number
  crew: { played: number; won: number }
  imposter: { played: number; won: number }
  /** Votes cast as crew, skips left out. */
  votes: { cast: number; right: number }
  streak: { now: number; best: number }
}

/** `rounds` are oldest first. */
export function summarise(rounds: readonly RoundFact[]): PlayerRecord {
  const record: PlayerRecord = {
    rounds: rounds.length,
    crew: { played: 0, won: 0 },
    imposter: { played: 0, won: 0 },
    votes: { cast: 0, right: 0 },
    streak: { now: 0, best: 0 },
  }
  for (const round of rounds) {
    const side = round.i ? record.imposter : record.crew
    side.played += 1
    if (round.w) side.won += 1
    if (!round.i && (round.v === 'right' || round.v === 'wrong')) {
      record.votes.cast += 1
      if (round.v === 'right') record.votes.right += 1
    }
    record.streak.now = round.w ? record.streak.now + 1 : 0
    record.streak.best = Math.max(record.streak.best, record.streak.now)
  }
  return record
}

/** Whole percent, or null when there is nothing to divide by. */
export const rate = (part: number, whole: number): number | null =>
  whole > 0 ? Math.round((part / whole) * 100) : null

/** The longest run in which every round passes. */
function longestRun(rounds: readonly RoundFact[], passes: (r: RoundFact) => boolean): number {
  let run = 0
  let best = 0
  for (const r of rounds) {
    run = passes(r) ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

const count = (rounds: readonly RoundFact[], passes: (r: RoundFact) => boolean) => rounds.filter(passes).length
const crew = (rounds: readonly RoundFact[]) => rounds.filter((r) => !r.i)
const imposter = (rounds: readonly RoundFact[]) => rounds.filter((r) => r.i)

/** Every badge: how far along somebody is, and how far they have to go. */
const BADGES = {
  first_round: { goal: 1, done: (r) => r.length },
  first_catch: { goal: 1, done: (r) => count(crew(r), (x) => x.w && x.v === 'right') },
  first_lie: { goal: 1, done: (r) => count(imposter(r), (x) => x.w) },
  both_sides: { goal: 2, done: (r) => Number(crew(r).some((x) => x.w)) + Number(imposter(r).some((x) => x.w)) },
  word_thief: { goal: 1, done: (r) => count(imposter(r), (x) => x.w && x.r === 'imposter_stole') },
  framed: { goal: 1, done: (r) => count(imposter(r), (x) => x.w && x.r === 'wrong_accusation') },
  hawk_eye: { goal: 3, done: (r) => longestRun(crew(r).filter((x) => x.v !== 'skip' && x.v !== 'none'), (x) => x.v === 'right') },
  detective: { goal: 10, done: (r) => count(crew(r), (x) => x.v === 'right') },
  perfect_liar: { goal: 3, done: (r) => longestRun(imposter(r), (x) => x.w) },
  hot_streak: { goal: 3, done: (r) => longestRun(r, (x) => x.w) },
  untouchable: { goal: 7, done: (r) => longestRun(r, (x) => x.w) },
  full_house: { goal: 8, done: (r) => Math.max(0, ...r.map((x) => x.n)) },
  good_host: { goal: 10, done: (r) => count(r, (x) => x.h) },
  well_read: { goal: 5, done: (r) => new Set(r.map((x) => x.k).filter(Boolean)).size },
  regular: { goal: 50, done: (r) => r.length },
} as const satisfies Record<string, { goal: number; done: (rounds: readonly RoundFact[]) => number }>

export type BadgeId = keyof typeof BADGES
export const BADGE_IDS = Object.keys(BADGES) as BadgeId[]

export type BadgeProgress = { id: BadgeId; done: number; goal: number; earned: boolean }

export const badgeProgress = (rounds: readonly RoundFact[]): BadgeProgress[] =>
  BADGE_IDS.map((id) => {
    const { goal, done } = BADGES[id]
    const at = Math.min(goal, done(rounds))
    return { id, done: at, goal, earned: at >= goal }
  })

export const earnedBadges = (rounds: readonly RoundFact[]): BadgeId[] =>
  badgeProgress(rounds).filter((b) => b.earned).map((b) => b.id)

/**
 * Badges to celebrate now. `seen` is what this browser has already shown; null the first time,
 * when anything older than the round just played is taken as known.
 */
export function newBadges(rounds: readonly RoundFact[], seen: readonly string[] | null): BadgeId[] {
  const known = new Set<string>(seen ?? earnedBadges(rounds.slice(0, -1)))
  return earnedBadges(rounds).filter((id) => !known.has(id))
}

type SavedRound = {
  winner: string
  was_imposter: boolean
  voted_for: string | null
  vote_was_skip: boolean | null
  imposter_player_id: string | null
  imposter_display_name: string | null
  voted_target_name: string | null
  player_count: number | null
  reveal_reason: string | null
  was_host: boolean | null
  word_pack_id: string | null
}

/** A row of `player_rounds` as a fact. get_shared_profile in migration 017 does the same in SQL. */
export function factFromRow(row: SavedRound): RoundFact {
  // Only one imposter's id is saved, so the second is known by name.
  const names = row.imposter_display_name?.split(' & ') ?? []
  const hit =
    row.voted_for === row.imposter_player_id || (row.voted_target_name !== null && names.includes(row.voted_target_name))
  return {
    w: (row.winner === 'imposter') === row.was_imposter && row.winner !== 'none',
    i: row.was_imposter,
    v: row.vote_was_skip ? 'skip' : !row.voted_for ? 'none' : hit ? 'right' : 'wrong',
    n: row.player_count ?? 0,
    r: row.reveal_reason,
    h: row.was_host === true,
    k: row.word_pack_id,
  }
}

const VOTES = ['right', 'wrong', 'skip', 'none']

/** Facts that came from storage or the network, with anything damaged left out. */
export function readFacts(value: unknown): RoundFact[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (f): f is RoundFact =>
      typeof f === 'object' &&
      f !== null &&
      typeof f.w === 'boolean' &&
      typeof f.i === 'boolean' &&
      VOTES.includes(f.v) &&
      typeof f.n === 'number' &&
      typeof f.h === 'boolean' &&
      (f.r === null || typeof f.r === 'string') &&
      (f.k === null || typeof f.k === 'string')
  )
}
