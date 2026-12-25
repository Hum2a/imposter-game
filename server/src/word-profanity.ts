/**
 * Word check for public tables, family packs, shared packs, and everywhere with
 * `WORD_PROFANITY_FILTER=true`. It stops the obvious. Reports and bans do the rest.
 * Blocked words match whole words, so "Scunthorpe" and "shiitake" pass.
 */

/** What a rude name becomes. */
export const SWAPPED_NAME = 'Guest'

/** Rude however they end: "fucking", "bitches". */
export const STEMS = ['fuck', 'motherfuck', 'shit', 'bullshit', 'bitch', 'cunt', 'whore', 'nigger', 'nigga', 'faggot', 'tranny']

/** These words, and their plurals. */
export const BASE_BLOCK: string[] = [
  'asshole', 'arsehole', 'bastard', 'dick', 'dickhead', 'cock', 'cocksucker', 'piss', 'slut', 'slag',
  'wanker', 'twat', 'retard', 'kike', 'paki', 'rapist', 'pedo', 'paedo',
  // Spanish
  'puta', 'mierda', 'cabrón', 'gilipollas', 'maricón', 'pendejo', 'hijueputa', 'coño',
  // Portuguese
  'caralho', 'merda', 'buceta', 'viado', 'foder', 'foda', 'arrombado',
]

/** Innocent words that begin like a stem. */
const FINE = new Set(['shitake', 'shittake', 'shittim'])

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')
const LOOKALIKES: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' }

/** Without its accent "coño" is "cono", an ice cream cone, so that one has to be spelled out. */
const BLOCK = new Set(BASE_BLOCK.flatMap((w) => (w === 'coño' ? [w] : [w, plain(w)])).flatMap((w) => [w, `${w}s`]))

function isRude(word: string): boolean {
  if (BLOCK.has(word)) return true
  const bare = plain(word)
  if (FINE.has(bare)) return false
  // "fuuuck" and "shiit" are read both ways.
  const spellings = [bare, bare.replace(/(.)\1{2,}/g, '$1$1'), bare.replace(/(.)\1{2,}/g, '$1')]
  return spellings.some((s) => (bare !== 'cono' && BLOCK.has(s)) || STEMS.some((stem) => s.startsWith(stem)))
}

function words(s: string): string[] {
  // "BigDick" and "big_dick" are two words; "sh1t" is one.
  const text = s.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase().normalize('NFC')
  const found = text.match(/[\p{L}\p{N}@$!]+/gu) ?? []
  const spelled = found.map((w) => (/\p{L}/u.test(w) ? w.replace(/!+$/, '').replace(/[013457@$!]/g, (c) => LOOKALIKES[c]!) : w))
  // "f u c k"
  const letters = text.match(/(?<![\p{L}\p{N}])\p{L}(?:[^\p{L}\p{N}]+\p{L}(?![\p{L}\p{N}])){2,}/gu) ?? []
  return [...found.map((w) => w.replace(/[@$!]+/g, '')), ...spelled, ...letters.map((l) => l.replace(/[^\p{L}]/gu, ''))]
}

export const textFailsProfanityFilter = (s: string): boolean => words(s).some(isRude)

export function pairFailsProfanityFilter(word: string, imposterWord: string): boolean {
  return textFailsProfanityFilter(word) || textFailsProfanityFilter(imposterWord)
}
