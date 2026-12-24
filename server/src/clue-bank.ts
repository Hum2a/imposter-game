import { WORD_PACKS } from './word-packs.ts'

/** Clues per pack word, lower case; the last one is for emoji rounds. */
export const CLUES: Record<string, string> = Object.assign(
  {},
  ...Object.values(WORD_PACKS).map((pack) => pack.clues)
)

export const cluesFor = (word: string) => CLUES[word.trim().toLowerCase()]?.split(' ') ?? []
