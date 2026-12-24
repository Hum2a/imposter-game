/**
 * Bot players. Everything here works from one input: the same redacted state
 * a person in that seat would be sent. Never pass room state to these
 * functions, or a bot could know what its seat should not.
 */
import { CLUES, cluesFor } from './clue-bank'
import { validateClueText, VOTE_SKIP, type ClueMutator } from './game-rules'

export const MAX_BOTS = 5
export const BOT_ID_PREFIX = 'bot:'
/** The label is part of the name, so every screen shows it. */
export const BOT_NAMES = ['Biscuit', 'Pickle', 'Waffle', 'Noodle', 'Mango'].map((n) => `${n} (bot)`)

/** The parts of a viewer's state a bot looks at. */
export interface BotView {
  viewerId: string
  word: string
  imposterWord: string
  players: Record<string, { id: string; isSpectator?: boolean }>
  revealedClues: Record<string, string>
  suspicion: Record<string, number>
  clueCycle: number
  gameSettings: { maxClueRounds: number; wagers: boolean }
  scores: Record<string, number>
  mutator: ClueMutator | null
  innocentId: string | null
  clueStrictWord: boolean
}

type Random = () => number
const pick = <T>(items: readonly T[], random: Random): T =>
  items[Math.floor(random() * items.length)]!

/** For custom words, categories and twists the word's own clues cannot meet. */
const VAGUE =
  'popular common classic famous fun useful simple nice cool big small bright quick loud quiet old weird heavy'
const FIRST_LETTER =
  'amazing brilliant classic decent famous good lovely memorable popular regular special typical'
const GENERIC = [...VAGUE.split(' '), ...FIRST_LETTER.split(' ')]
const EMOJI = ['🤔', '✨', '👍', '👀', '🎉', '🙃']
const RHYMES: Record<string, string> = {
  light: 'bright night white',
  cake: 'lake make snake',
  ball: 'tall small wall',
  day: 'play grey stay',
  tree: 'free sea three',
  snow: 'slow glow low',
  ring: 'king spring thing',
  boat: 'float coat goat',
}

/** A clue that follows this round's rules and that this bot has not used. */
export function botClue(view: BotView, used: readonly string[], random: Random = Math.random) {
  const { mutator } = view
  const word = view.word || view.imposterWord
  const usable = (clues: readonly string[]) =>
    clues.filter(
      (c) =>
        'ok' in validateClueText(c, mutator?.kind !== 'emoji', mutator) &&
        c !== word.toLowerCase() &&
        !used.includes(c)
    )
  const pools =
    mutator?.kind === 'rhyme'
      ? [RHYMES[mutator.value]?.split(' ') ?? []]
      : [cluesFor(word), mutator?.kind === 'emoji' ? EMOJI : GENERIC]
  for (const pool of pools) {
    const options = usable(pool)
    if (options.length > 0) return pick(options, random)
  }
  return pick(mutator?.kind === 'emoji' ? EMOJI : GENERIC, random)
}

/** Who gave a clue that does not fit this bot's word? A hunch, not a calculation. */
export function botVote(
  view: BotView,
  random: Random = Math.random
): { targetId: string; wager: number } {
  const others = Object.values(view.players).filter(
    (p) => p.id !== view.viewerId && !p.isSpectator && p.id !== view.innocentId
  )
  const early = view.clueCycle < view.gameSettings.maxClueRounds
  if (others.length === 0 || (early && random() < 0.1)) return { targetId: VOTE_SKIP, wager: 0 }

  const fits = new Set(cluesFor(view.word || view.imposterWord))
  const elsewhere = new Set(Object.values(CLUES).flatMap((c) => c.split(' ')))
  const doubt = (id: string) => {
    const clue = (view.revealedClues[id] ?? '').toLowerCase()
    const oddness = !clue ? 2 : fits.has(clue) ? -2 : elsewhere.has(clue) ? 1.5 : 0
    return oddness + Math.min(view.suspicion[id] ?? 0, 3) * 0.5 + random() * 5
  }
  const [suspect] = others
    .map((p) => ({ id: p.id, doubt: doubt(p.id) }))
    .sort((a, b) => b.doubt - a.doubt)
  const canStake = view.gameSettings.wagers && (view.scores[view.viewerId] ?? 0) > 0
  return { targetId: suspect!.id, wager: canStake && suspect!.doubt > 5 ? 1 : 0 }
}

/** A caught bot works back from the clues on the table, and is often wrong. */
export function botGuess(view: BotView, random: Random = Math.random): string {
  const own = (view.word || view.imposterWord).toLowerCase()
  const words = Object.keys(CLUES).filter((w) => w !== own)
  const heard = Object.entries(view.revealedClues)
    .filter(([id]) => id !== view.viewerId)
    .map(([, clue]) => clue.toLowerCase())
  const matches = (w: string) => heard.filter((c) => cluesFor(w).includes(c)).length
  const best = Math.max(...words.map(matches))
  if (best === 0 || random() < 0.4) return pick(words, random)
  return pick(
    words.filter((w) => matches(w) === best),
    random
  )
}
