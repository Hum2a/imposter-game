/**
 * Bot players. Everything here works from one input: the same redacted state
 * a person in that seat would be sent. Never pass room state to these
 * functions, or a bot could know what its seat should not.
 */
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

/** Clues per pack word; the last one is for emoji rounds. */
const CLUES: Record<string, string> = {
  pizza: 'cheese slice oven delivery 🧀',
  burger: 'bun patty grill ketchup 🍟',
  cat: 'whiskers purr claws litter 🐾',
  dog: 'bark fetch leash loyal 🦴',
  beach: 'sand waves towel seagull 🌊',
  pool: 'chlorine lane dive tiles 🤿',
  coffee: 'beans morning bitter roast ⏰',
  tea: 'kettle leaves milk brew 🫖',
  football: 'goal stadium penalty boots 🥅',
  rugby: 'scrum tackle muddy oval 💪',
  guitar: 'strings strum chords campfire 🔥',
  piano: 'keys pedals concert black 🎼',
  shark: 'fin teeth predator ocean 🦷',
  dolphin: 'clever leaping friendly clicks 🌊',
  skiing: 'slopes poles goggles alpine 🏔️',
  snowboarding: 'halfpipe tricks boots mountain ❄️',
  lemon: 'sour yellow zest pancakes 💛',
  lime: 'green sharp tequila wedge 💚',
  castle: 'moat king towers siege 👑',
  mansion: 'rich huge butler garden 💰',
  sword: 'knight blade sheath duel ⚔️',
  axe: 'chop lumberjack handle logs 🪵',
  mars: 'red rover planet dusty 🔴',
  moon: 'night craters tides landing 🌙',
  sushi: 'rice seaweed rolls wasabi 🥢',
  sashimi: 'raw slices fresh salmon 🐟',
  taco: 'shell crunchy salsa folded 🌶️',
  burrito: 'wrapped beans rice hefty 🫘',
  ramen: 'noodles broth egg slurp 🍜',
  pho: 'broth herbs vietnamese beef 🌿',
  croissant: 'buttery flaky french crescent 🥐',
  bagel: 'hole chewy cream boiled ⭕',
  'ice cream': 'cone cold scoop summer ☀️',
  gelato: 'italian creamy scoop dense 🇮🇹',
  apple: 'orchard crunchy pie doctor 🥧',
  pear: 'green juicy bottom soft 💚',
  steak: 'rare grill sizzle knife 🔪',
  salmon: 'pink upstream smoked fish 🌊',
  muffin: 'blueberry breakfast paper dome 🫐',
  donut: 'glazed hole sprinkles police ⭕',
  thunder: 'loud rumble storm boom 🔊',
  lightning: 'flash bolt storm strike ⚡',
  river: 'flowing bank bridge current 🌉',
  lake: 'still ducks boating shore 🦆',
  forest: 'trees trail shade pine 🌲',
  jungle: 'vines humid monkeys dense 🐒',
  sunrise: 'early dawn east morning 🌅',
  sunset: 'evening west dusk orange 🌇',
  volcano: 'lava erupt ash crater 🔥',
  geyser: 'steam spout hot eruption 💨',
  eagle: 'soaring talons bald national 🪶',
  hawk: 'swooping sharp eyesight hunter 👀',
  rose: 'thorns valentine red petals 💘',
  tulip: 'dutch bulb spring field 🇳🇱',
  winter: 'cold snow scarf dark ❄️',
  autumn: 'leaves crisp orange harvest 🍂',
  chess: 'king checkmate knight strategy ♟️',
  checkers: 'jumping diagonal board crowned ⚫',
  mario: 'plumber mushroom jump moustache 🍄',
  sonic: 'fast rings blue spiky 💨',
  fortnite: 'battle dances island building 🕺',
  minecraft: 'blocks mining creeper pixels ⛏️',
  poker: 'bluff chips flush river 😐',
  blackjack: 'dealer casino hit cards 🃏',
  basketball: 'hoop dribble court tall ⛹️',
  volleyball: 'net spike serve beach 🏖️',
  racing: 'track laps speed finish 🏁',
  platformer: 'jumping levels ledges coins 🪙',
}
const cluesFor = (word: string) => CLUES[word.trim().toLowerCase()]?.split(' ') ?? []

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
