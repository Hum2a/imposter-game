import type { GameSettings } from '../types/game'

/** The room's starting rules; must match `defaultGameSettings` in server/src/room.ts. */
const classic: GameSettings = {
  writeSeconds: 20,
  maxClueRounds: 5,
  voteSeconds: 90,
  newWordPairEachClueCycle: false,
  rotateHostEachRound: false,
  strictTurnOrder: false,
  twoImposters: false,
  finalGuess: true,
  categoryOnly: false,
  chaosRounds: false,
  roleDetective: false,
  roleJester: false,
  roleDecoy: false,
  clueMutators: false,
  wagers: false,
  matchTarget: 0,
  seriesRounds: 0,
  discussionSeconds: 0,
  wordLevel: 'any',
  defence: false,
  wheel: false,
}

/** Must match `MATCH_TARGETS` in server/src/game-rules.ts. */
export const MATCH_TARGETS = [0, 5, 10, 15, 20]
/** Must match `SERIES_ROUNDS` in server/src/game-rules.ts. */
export const SERIES_ROUNDS = [0, 3, 5, 7, 10]
/** Must match `WORD_LEVELS` in server/src/word-packs.ts. */
export const WORD_LEVELS = ['any', 'easy', 'hard'] as const
/** Must match `DISCUSSION_SECONDS` in server/src/game-rules.ts. */
export const DISCUSSION_SECONDS = [0, 30, 60, 90, 120]

/** One-tap rule sets. Names and blurbs are `presets.<id>` and `presets.<id>Desc`. */
export const PRESETS = {
  quick: { ...classic, writeSeconds: 15, maxClueRounds: 1, voteSeconds: 45, matchTarget: 5 },
  classic,
  chaos: {
    ...classic,
    maxClueRounds: 3,
    voteSeconds: 60,
    twoImposters: true,
    chaosRounds: true,
    roleJester: true,
    roleDecoy: true,
    clueMutators: true,
    wagers: true,
    matchTarget: 10,
  },
  family: {
    ...classic,
    writeSeconds: 45,
    maxClueRounds: 3,
    voteSeconds: 120,
    rotateHostEachRound: true,
    wordLevel: 'easy',
  },
  hardcore: {
    ...classic,
    writeSeconds: 15,
    maxClueRounds: 2,
    voteSeconds: 45,
    strictTurnOrder: true,
    twoImposters: true,
    categoryOnly: true,
    finalGuess: false,
    wagers: true,
    matchTarget: 15,
    wordLevel: 'hard',
  },
} satisfies Record<string, GameSettings>

export type PresetId = keyof typeof PRESETS
export const PRESET_IDS = Object.keys(PRESETS) as PresetId[]

/** The preset these settings match exactly, or null when the host changed something. */
export function presetFor(settings: GameSettings): PresetId | null {
  const keys = Object.keys(classic) as (keyof GameSettings)[]
  return PRESET_IDS.find((id) => keys.every((key) => PRESETS[id][key] === settings[key])) ?? null
}
