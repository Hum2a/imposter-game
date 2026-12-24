import { cluesFor } from '../../server/src/clue-bank.ts'
import { WORD_PACKS } from '../../server/src/word-packs.ts'

/** Three tables a day. The day changes at 00:00 UTC for everyone. */
export const TABLES_PER_DAY = 3
const DAY_MS = 86_400_000
const FIRST_DAY = Date.UTC(2026, 0, 1)
const NAMES = ['Ivy', 'Otto', 'Zara', 'Milo', 'Juno', 'Rex', 'Nell', 'Hugo', 'Tess', 'Finn']

export type DailyTable = {
  seats: { name: string; clue: string }[]
  /** Index of the imposter's seat. */
  imposter: number
  word: string
  imposterWord: string
}

export const dailyDate = (now = Date.now()) => new Date(now).toISOString().slice(0, 10)
export const dailyNumber = (date: string) => (Date.parse(date) - FIRST_DAY) / DAY_MS + 1
export const nextDailyAt = (now = Date.now()) => (Math.floor(now / DAY_MS) + 1) * DAY_MS

/** Small seeded generator (mulberry32): the same date gives every browser the same puzzle. */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j]!, list[i]!]
  }
  return list
}

const textClues = (word: string) => cluesFor(word).slice(0, 4)
/** No seasonal packs, and nothing few people would know. */
export const DAILY_PAIRS = Object.values(WORD_PACKS)
  .filter((p) => !p.seasonal)
  .flatMap((p) => p.pairs.filter((_, i) => p.levels[i]!.difficulty < 3))

/**
 * The day's tables. Pairs run through the whole list in a new order each
 * time, so a pair does not come back until the others have been used.
 */
export function dailyTables(date: string): DailyTable[] {
  const day = dailyNumber(date) - 1
  const daysPerLap = Math.floor(DAILY_PAIRS.length / TABLES_PER_DAY)
  const lap = Math.floor(day / daysPerLap)
  const order = shuffled(DAILY_PAIRS, seeded(lap * 7919 + 17))
  const start = (day - lap * daysPerLap) * TABLES_PER_DAY
  const random = seeded(day * 104_729 + 1)
  return order.slice(start, start + TABLES_PER_DAY).map((pair) => {
    const [word, imposterWord] = random() < 0.5 ? pair : [pair[1], pair[0]]
    const crewClues = textClues(word)
    const odd = shuffled(
      textClues(imposterWord).filter((c) => !crewClues.includes(c)),
      random
    )[0]!
    const clues = shuffled([...crewClues, odd], random)
    const names = shuffled(NAMES, random)
    return {
      seats: clues.map((clue, i) => ({ name: names[i]!, clue })),
      imposter: clues.indexOf(odd),
      word,
      imposterWord,
    }
  })
}

export const dailyScore = (tables: DailyTable[], picks: readonly number[]) =>
  picks.filter((p, i) => tables[i]?.imposter === p).length

/** Days in a row up to today. A day not played yet does not break it until the day is over. */
export function dailyStreak(days: Iterable<string>, today: string): number {
  const played = new Set(days)
  let day = Date.parse(today)
  if (!played.has(today)) day -= DAY_MS
  let streak = 0
  while (played.has(dailyDate(day))) {
    streak++
    day -= DAY_MS
  }
  return streak
}

/** Squares only: no names, clues or words. */
export function dailyShareText(
  date: string,
  tables: DailyTable[],
  picks: readonly number[],
  url: string
): string {
  const squares = tables.map((t, i) => (t.imposter === picks[i] ? '🟩' : '🟥')).join('')
  return `Daily Imposter #${dailyNumber(date)} ${dailyScore(tables, picks)}/${tables.length}\n${squares}\n${url}`
}
