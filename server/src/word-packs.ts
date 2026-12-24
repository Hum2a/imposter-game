/** Curated word pairs. Pack ids must match `src/data/word-pack-options.ts` for the client UI. */
import classic from './packs/classic.ts'
import food from './packs/food.ts'
import games from './packs/games.ts'
import nature from './packs/nature.ts'
import screen from './packs/screen.ts'
import places from './packs/places.ts'
import life from './packs/life.ts'
import tech from './packs/tech.ts'
import music from './packs/music.ts'
import sport from './packs/sport.ts'
import kids from './packs/kids.ts'
import halloween from './packs/halloween.ts'
import christmas from './packs/christmas.ts'
import summer from './packs/summer.ts'

/** 1 is low, 3 is high. */
export type Level = 1 | 2 | 3
export type PairLevels = {
  /** How alike the two words are. Alike pairs are harder on the crew. */
  similarity: Level
  /** How hard the words are to know and describe. */
  difficulty: Level
}

export type WordPack = {
  id: string
  label: string
  pairs: [string, string][]
  /** Same order as `pairs`. */
  levels: PairLevels[]
  /** Category id for each crew word: all a category-only imposter is told. Translated by the client (`categories.*`). */
  categoryByWord: Record<string, string>
  /** Four clues and an emoji per word, for bots and the daily puzzle. Keys are lower case. */
  clues: Record<string, string>
  /** Safe for all ages: rude clues and custom words are always blocked. */
  family?: boolean
  /** Only fits part of the year, so the daily puzzle leaves it out. */
  seasonal?: boolean
}

export const DEFAULT_WORD_PACK_ID = 'classic'

/**
 * One pair per line, under a `# category` heading:
 * `Word=four one word clues 🙂/Partner=four one word clues 🙂 21`
 * The two digits are similarity, then difficulty. A word that already has
 * clues in another pack can leave them out.
 */
export function parsePack(
  id: string,
  label: string,
  text: string,
  flags: Pick<WordPack, 'family' | 'seasonal'> = {}
): WordPack {
  const pack: WordPack = { ...flags, id, label, pairs: [], levels: [], categoryByWord: {}, clues: {} }
  let category = ''
  for (const line of text.trim().split('\n')) {
    if (line.startsWith('# ')) {
      category = line.slice(2)
      continue
    }
    const found = /^([^=/]+)(?:=([^/]+))?\/([^=/]+?)(?:=(.+))? ([123])([123])$/.exec(line)
    if (!found || !category) throw new Error(`Bad line in word pack ${id}: ${line}`)
    const [, word, clues, partner, partnerClues, similarity, difficulty] = found
    pack.pairs.push([word!, partner!])
    pack.levels.push({ similarity: Number(similarity) as Level, difficulty: Number(difficulty) as Level })
    pack.categoryByWord[word!] = category
    if (clues) pack.clues[word!.toLowerCase()] = clues
    if (partnerClues) pack.clues[partner!.toLowerCase()] = partnerClues
  }
  return pack
}

export const WORD_PACKS: Record<string, WordPack> = Object.fromEntries(
  [
    parsePack('classic', 'Classic mix', classic),
    parsePack('food', 'Food & drinks', food),
    parsePack('games', 'Games & sports', games),
    parsePack('screen', 'Movies & TV', screen),
    parsePack('places', 'Around the world', places),
    parsePack('nature', 'Animals & nature', nature, { family: true }),
    parsePack('life', 'Everyday life', life, { family: true }),
    parsePack('tech', 'Games & internet', tech),
    parsePack('music', 'Music', music),
    parsePack('sport', 'Sport', sport),
    parsePack('kids', 'Kids', kids, { family: true }),
    parsePack('halloween', 'Halloween', halloween, { seasonal: true }),
    parsePack('christmas', 'Christmas', christmas, { seasonal: true }),
    parsePack('summer', 'Summer', summer, { seasonal: true }),
  ].map((pack) => [pack.id, pack])
)

export function getWordPack(packId: string): WordPack {
  return (isValidPackId(packId) && WORD_PACKS[packId]) || WORD_PACKS[DEFAULT_WORD_PACK_ID]!
}

/** `easy` pairs use well-known words that are not too alike; `hard` is the rest. */
export const WORD_LEVELS = ['any', 'easy', 'hard'] as const
export type WordLevel = (typeof WORD_LEVELS)[number]
/** A pack with fewer pairs than this at a level plays all of them instead. */
const MIN_AT_LEVEL = 5

export const pairKey = (pair: readonly [string, string]) => pair.join(' / ')

export function pairsAtLevel(pack: WordPack, level: WordLevel): [string, string][] {
  if (level === 'any') return pack.pairs
  const chosen = pack.pairs.filter((_, i) => {
    const { similarity, difficulty } = pack.levels[i]!
    return (similarity < 3 && difficulty === 1) === (level === 'easy')
  })
  return chosen.length >= MIN_AT_LEVEL ? chosen : pack.pairs
}

/** A pair this room has not played. Once all are used the deck starts again, never with the last one. */
export function drawPair(
  pairs: readonly [string, string][],
  used: readonly string[],
  random: () => number = Math.random
): { pair: [string, string]; reshuffled: boolean } | null {
  const fresh = pairs.filter((p) => !used.includes(pairKey(p)))
  const reshuffled = fresh.length === 0
  const again = pairs.filter((p) => pairKey(p) !== used.at(-1))
  const from = !reshuffled ? fresh : again.length > 0 ? again : pairs
  const pair = from[Math.floor(random() * from.length)]
  return pair ? { pair, reshuffled } : null
}

export function categoryFor(pack: WordPack, crewWord: string): string {
  return pack.categoryByWord[crewWord] ?? 'things'
}

export function isValidPackId(packId: string): boolean {
  return Object.hasOwn(WORD_PACKS, packId)
}
