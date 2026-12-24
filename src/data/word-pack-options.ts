/** Labels for lobby UI — `id` values must match `server/src/word-packs.ts`. */

export const DEFAULT_WORD_PACK_ID = 'classic' as const

export type WordPackOption = {
  id: string
  label: string
  hint?: string
  /** Safe for all ages. The server also blocks rude words while one is picked. */
  family?: boolean
  /** First and last day (MM-DD) the lobby suggests it. It can be picked all year. */
  season?: [string, string]
}

export const WORD_PACK_OPTIONS: WordPackOption[] = [
  { id: 'classic', label: 'Classic mix', hint: 'A bit of everything' },
  { id: 'food', label: 'Food & drinks' },
  { id: 'games', label: 'Games & sports' },
  { id: 'screen', label: 'Movies & TV', hint: 'No spoilers, promise' },
  { id: 'places', label: 'Around the world', hint: 'Countries, cities and landmarks' },
  { id: 'nature', label: 'Animals & nature', hint: 'Family-friendly', family: true },
  { id: 'life', label: 'Everyday life', hint: 'Jobs, school and home. Family-friendly', family: true },
  { id: 'tech', label: 'Games & internet', hint: 'For people who are online too much' },
  { id: 'music', label: 'Music', hint: 'Bands, genres and instruments' },
  { id: 'sport', label: 'Sport', hint: 'From curling to the World Cup' },
  { id: 'kids', label: 'Kids', hint: 'Easy words for all ages', family: true },
  { id: 'halloween', label: 'Halloween', hint: 'Seasonal', season: ['10-01', '10-31'] },
  { id: 'christmas', label: 'Christmas', hint: 'Seasonal', season: ['12-01', '12-31'] },
  { id: 'summer', label: 'Summer', hint: 'Seasonal', season: ['06-15', '08-31'] },
]

/** A pack to suggest today, by the player's own calendar. */
export function packInSeason(now = new Date()): WordPackOption | undefined {
  const today = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return WORD_PACK_OPTIONS.find((p) => p.season && p.season[0] <= today && today <= p.season[1])
}

export function labelForWordPackId(id: string): string {
  return WORD_PACK_OPTIONS.find((p) => p.id === id)?.label ?? id
}
