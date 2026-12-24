/** Curated word pairs. Pack ids must match `src/data/word-pack-options.ts` for the client UI. */
import classic from './packs/classic.ts'
import food from './packs/food.ts'
import games from './packs/games.ts'
import nature from './packs/nature.ts'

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
}

export const DEFAULT_WORD_PACK_ID = 'classic'

/**
 * One pair per line, under a `# category` heading:
 * `Word=four one word clues 🙂/Partner=four one word clues 🙂 21`
 * The two digits are similarity, then difficulty. A word that already has
 * clues in another pack can leave them out.
 */
export function parsePack(id: string, label: string, text: string): WordPack {
  const pack: WordPack = { id, label, pairs: [], levels: [], categoryByWord: {}, clues: {} }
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
    parsePack('nature', 'Nature', nature),
    parsePack('games', 'Games & sports', games),
  ].map((pack) => [pack.id, pack])
)

export function getWordPack(packId: string): WordPack {
  return WORD_PACKS[packId] ?? WORD_PACKS[DEFAULT_WORD_PACK_ID]!
}

export function categoryFor(pack: WordPack, crewWord: string): string {
  return pack.categoryByWord[crewWord] ?? 'things'
}

export function isValidPackId(packId: string): boolean {
  return packId in WORD_PACKS
}
