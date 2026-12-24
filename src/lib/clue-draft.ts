import type { GameState } from '../types/game'

const KEY = 'imposter-clue-draft'

/** Names one spell of clue writing, so an old draft never turns up in a new one. */
export const draftSlot = (room: string, g: Pick<GameState, 'round' | 'clueCycle' | 'voteSession'>) =>
  [room, g.round, g.clueCycle, g.voteSession ?? 0].join('|')

/** Kept for this tab only, so a refresh or a dropped connection does not lose it. */
export function readClueDraft(slot: string): string {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { slot?: string; text?: unknown } | null
    return saved?.slot === slot && typeof saved.text === 'string' ? saved.text : ''
  } catch {
    return ''
  }
}

export function saveClueDraft(slot: string, text: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ slot, text }))
  } catch {
    /* storage blocked */
  }
}

const same = (a: string, b: string) =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase() && a.trim() !== ''

/** What is risky about a clue. The server takes it either way. */
export function clueWarning(
  draft: string,
  ownWord: string,
  earlier: readonly string[]
): 'word' | 'repeat' | null {
  if (same(draft, ownWord)) return 'word'
  return earlier.some((clue) => same(draft, clue)) ? 'repeat' : null
}
