/** Curated word pairs per pack. IDs must match `src/data/word-pack-options.ts` for the client UI. */

export type WordPack = {
  id: string
  label: string
  pairs: [string, string][]
  /** What a category-only imposter is told. Ids are translated by the client (`categories.*`). */
  category: string
  /** Closer category for some crew words, for packs that mix subjects. */
  categoryByWord?: Record<string, string>
}

export const DEFAULT_WORD_PACK_ID = 'classic'

const classic: [string, string][] = [
  ['Pizza', 'Burger'],
  ['Cat', 'Dog'],
  ['Beach', 'Pool'],
  ['Coffee', 'Tea'],
  ['Football', 'Rugby'],
  ['Guitar', 'Piano'],
  ['Shark', 'Dolphin'],
  ['Skiing', 'Snowboarding'],
  ['Lemon', 'Lime'],
  ['Castle', 'Mansion'],
  ['Sword', 'Axe'],
  ['Mars', 'Moon'],
]

const classicCategories: Record<string, string> = {
  Pizza: 'food',
  Cat: 'animals',
  Beach: 'places',
  Coffee: 'drinks',
  Football: 'sports',
  Guitar: 'instruments',
  Shark: 'animals',
  Skiing: 'sports',
  Lemon: 'food',
  Castle: 'buildings',
  Sword: 'weapons',
  Mars: 'space',
}

const food: [string, string][] = [
  ['Sushi', 'Sashimi'],
  ['Taco', 'Burrito'],
  ['Ramen', 'Pho'],
  ['Croissant', 'Bagel'],
  ['Ice cream', 'Gelato'],
  ['Apple', 'Pear'],
  ['Steak', 'Salmon'],
  ['Muffin', 'Donut'],
]

const nature: [string, string][] = [
  ['Thunder', 'Lightning'],
  ['River', 'Lake'],
  ['Forest', 'Jungle'],
  ['Sunrise', 'Sunset'],
  ['Volcano', 'Geyser'],
  ['Eagle', 'Hawk'],
  ['Rose', 'Tulip'],
  ['Winter', 'Autumn'],
]

const games: [string, string][] = [
  ['Chess', 'Checkers'],
  ['Mario', 'Sonic'],
  ['Fortnite', 'Minecraft'],
  ['Poker', 'Blackjack'],
  ['Basketball', 'Volleyball'],
  ['Racing', 'Platformer'],
]

export const WORD_PACKS: Record<string, WordPack> = {
  classic: { id: 'classic', label: 'Classic mix', pairs: classic, category: 'things', categoryByWord: classicCategories },
  food: { id: 'food', label: 'Food & drinks', pairs: food, category: 'food' },
  nature: { id: 'nature', label: 'Nature', pairs: nature, category: 'nature' },
  games: { id: 'games', label: 'Games & sports', pairs: games, category: 'games' },
}

export function getWordPack(packId: string): WordPack {
  return WORD_PACKS[packId] ?? WORD_PACKS[DEFAULT_WORD_PACK_ID]!
}

export function categoryFor(pack: WordPack, crewWord: string): string {
  return pack.categoryByWord?.[crewWord] ?? pack.category
}

export function isValidPackId(packId: string): boolean {
  return packId in WORD_PACKS
}
