import { validateClueText } from '../../server/src/game-rules.ts'

/** The pretend players. Clues are locale keys. */
export const TUTORIAL_SEATS = [
  { name: 'Waffle', clue: 'tutorial.clue1' },
  { name: 'Biscuit', clue: 'tutorial.clue2' },
  { name: 'Noodle', clue: 'tutorial.clue3' },
] as const
export const TUTORIAL_IMPOSTER = 1

/** Why a practice clue will not do, or null. Uses the game's own one-word rule. */
export function checkTutorialClue(raw: string, word: string): 'needOneWord' | 'tooObvious' | null {
  const result = validateClueText(raw, false)
  if (!('ok' in result)) return 'needOneWord'
  return result.ok.toLowerCase().includes(word.toLowerCase()) ? 'tooObvious' : null
}

/** Votes with the player's own added. The imposter is always caught. `name` is null for the player. */
export function tutorialVotes(vote: number): { name: string | null; count: number }[] {
  // Waffle and Noodle vote for the imposter, who votes for the player.
  const counts = TUTORIAL_SEATS.map(
    (_, i) => (i === TUTORIAL_IMPOSTER ? 2 : 0) + (i === vote ? 1 : 0)
  )
  return [
    ...TUTORIAL_SEATS.map((s, i) => ({ name: s.name as string | null, count: counts[i]! })),
    { name: null, count: 1 },
  ]
    .filter((v) => v.count > 0)
    .sort((a, b) => b.count - a.count)
}
