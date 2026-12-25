import { newBadges, readFacts, type BadgeId, type RoundFact } from './player-record.ts'

const KEY = 'imposter_record'
const SEEN_KEY = 'imposter_badges_seen'
const KEEP = 500

type Saved = { rounds: RoundFact[]; last: string | null }

function load(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { rounds?: unknown; last?: unknown }
    return { rounds: readFacts(saved?.rounds), last: typeof saved?.last === 'string' ? saved.last : null }
  } catch {
    return { rounds: [], last: null }
  }
}

/** This browser's own rounds, oldest first. */
export const localRounds = (): RoundFact[] => load().rounds

/** Keeps a finished round here. False when it was already kept, so a refresh counts once. */
export function keepLocalRound(id: string, fact: RoundFact): boolean {
  const saved = load()
  if (saved.last === id) return false
  try {
    localStorage.setItem(KEY, JSON.stringify({ rounds: [...saved.rounds, fact].slice(-KEEP), last: id }))
  } catch {
    /* private mode */
  }
  return true
}

/** The badges to celebrate, remembered so each is celebrated once. */
export function claimNewBadges(rounds: readonly RoundFact[]): BadgeId[] {
  let seen: string[] | null = null
  try {
    const saved = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null') as unknown
    if (Array.isArray(saved)) seen = saved.filter((id) => typeof id === 'string')
  } catch {
    /* start again */
  }
  const fresh = newBadges(rounds, seen)
  const known = new Set([...(seen ?? newBadges(rounds, [])), ...fresh])
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...known]))
  } catch {
    /* private mode */
  }
  return fresh
}
