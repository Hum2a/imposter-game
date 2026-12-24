import { textFailsProfanityFilter } from '../../server/src/word-profanity.ts'

const MAX_LEN = 40

export type WordPair = { crew: string; imposter: string }

/** Same rules as PartyKit `normalizeWordPair`: non-empty, distinct (case-insensitive), max length. */
export function isValidWordPair(crew: string, imposter: string): boolean {
  const w = crew.trim().slice(0, MAX_LEN)
  const i = imposter.trim().slice(0, MAX_LEN)
  if (w.length < 1 || i.length < 1) return false
  if (w.toLowerCase() === i.toLowerCase()) return false
  return true
}

/** First non-empty, non-# line split by comma, pipe, or tab → crew + imposter (trimmed, max 40 chars). */
export function parseFirstPastedPair(text: string): WordPair | null {
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const parts = t.split(/[,|\t]/).map((s) => s.trim()).filter(Boolean)
    if (parts.length >= 2) {
      const crew = parts[0]!.slice(0, MAX_LEN)
      const imposter = parts[1]!.slice(0, MAX_LEN)
      if (!isValidWordPair(crew, imposter)) continue
      return { crew: crew.trim(), imposter: imposter.trim() }
    }
  }
  return null
}

/** `skipped` lines are left out; the rest are only warnings. */
export type PairIssue = 'format' | 'same' | 'duplicate' | 'reversed' | 'similar' | 'rude' | 'long'
const SKIPPED: readonly PairIssue[] = ['format', 'same', 'duplicate', 'reversed']
export const isSkipped = (issue: PairIssue) => SKIPPED.includes(issue)

export type LineReport = { line: number; text: string; issue: PairIssue }

const plain = (s: string) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')

/** One letter added, removed or swapped. */
function oneEditApart(a: string, b: string): boolean {
  if (a.length > b.length) [a, b] = [b, a]
  if (b.length - a.length > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(a.length === b.length ? i + 1 : i) === b.slice(i + 1)
}

/** Cat / Cats, Café / Cafe, Colour / Color. Short words like Goat / Boat are fine. */
function tooSimilar(crew: string, imposter: string): boolean {
  const [a, b] = [plain(crew), plain(imposter)].sort((x, y) => x.length - y.length) as [string, string]
  if (!a) return false
  if (a === b || b === `${a}s` || b === `${a}es`) return true
  return a.length >= 5 && oneEditApart(a, b)
}

/** What is wrong with one pair on its own, or null. */
export function pairIssue(crew: string, imposter: string): PairIssue | null {
  const [a, b] = [crew.trim(), imposter.trim()]
  if (!a || !b) return 'format'
  if (a.slice(0, MAX_LEN).toLowerCase() === b.slice(0, MAX_LEN).toLowerCase()) return 'same'
  if (textFailsProfanityFilter(a) || textFailsProfanityFilter(b)) return 'rude'
  if (a.length > MAX_LEN || b.length > MAX_LEN) return 'long'
  return tooSimilar(a, b) ? 'similar' : null
}

/** Check pasted text line by line (same line format as `parseFirstPastedPair`). */
export function checkPastedPairs(text: string): { pairs: WordPair[]; reports: LineReport[] } {
  const pairs: WordPair[] = []
  const reports: LineReport[] = []
  const seen = new Set<string>()
  text.split(/\r?\n/).forEach((raw, i) => {
    const t = raw.trim()
    if (!t || t.startsWith('#')) return
    const [crew = '', imposter = ''] = t.split(/[,|\t]/).map((p) => p.trim()).filter(Boolean)
    const key = (x: string, y: string) => JSON.stringify([x.toLowerCase(), y.toLowerCase()])
    let issue = pairIssue(crew, imposter)
    if (!issue || !isSkipped(issue)) {
      if (seen.has(key(crew, imposter))) issue = 'duplicate'
      else if (seen.has(key(imposter, crew))) issue = 'reversed'
    }
    if (issue) reports.push({ line: i + 1, text: t.slice(0, 90), issue })
    if (issue && isSkipped(issue)) return
    seen.add(key(crew, imposter))
    pairs.push({ crew: crew.slice(0, MAX_LEN).trim(), imposter: imposter.slice(0, MAX_LEN).trim() })
  })
  return { pairs, reports }
}

/** Every usable pair from pasted lines. */
export const parseAllPastedPairs = (text: string): WordPair[] => checkPastedPairs(text).pairs

/** Serialize pairs for the paste textarea (one pair per line). */
export function formatPairsForPaste(pairs: WordPair[]): string {
  return pairs.map((p) => `${p.crew}, ${p.imposter}`).join('\n')
}
