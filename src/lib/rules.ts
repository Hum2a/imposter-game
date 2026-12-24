import type { GameSettings } from '../types/game'

/** Must match server/src/game-rules.ts; tests/rules.test.ts compares them. */
export const RULE_NUMBERS = {
  callsPerRound: 2,
  defenceSpeak: 15,
  defenceRethink: 10,
  defenceChanges: 3,
  finalGuess: 20,
}

/** Rules explained by their lobby hint when they are on. */
const EXTRAS = [
  'newWordPairEachClueCycle',
  'twoImposters',
  'clueMutators',
  'roleDetective',
  'roleJester',
  'roleDecoy',
  'wagers',
  'chaosRounds',
  'wheel',
  'rotateHostEachRound',
] as const

/** On/off rules, in lobby order. Each needs `lobby.<key>Label`, `Help` and `GuestHint`. */
export const RULE_SWITCHES = [
  'finalGuess',
  'defence',
  'categoryOnly',
  'clueMutators',
  'twoImposters',
  'wagers',
  'wheel',
  'chaosRounds',
  'roleDetective',
  'roleJester',
  'roleDecoy',
  'strictTurnOrder',
  'newWordPairEachClueCycle',
  'rotateHostEachRound',
] as const

export type RuleLine = { key: string; values?: Record<string, number> }

/** The rules in play, in the order a round meets them, as i18n keys and numbers. */
export function ruleLines(s: GameSettings, strictClues: boolean): RuleLine[] {
  const n = RULE_NUMBERS
  const lines: (RuleLine | false)[] = [
    { key: s.categoryOnly ? 'rules.category' : 'rules.words' },
    { key: s.strictTurnOrder ? 'rules.clueInTurn' : 'rules.clue', values: { seconds: s.writeSeconds } },
    strictClues && { key: 'rules.letters' },
    { key: 'rules.rounds', values: { count: s.maxClueRounds } },
    { key: 'rules.call', values: { count: n.callsPerRound } },
    s.discussionSeconds > 0 && { key: 'rules.talk', values: { seconds: s.discussionSeconds } },
    { key: 'rules.vote', values: { seconds: s.voteSeconds } },
    { key: 'rules.skip' },
    { key: 'rules.most' },
    s.defence && {
      key: 'rules.defence',
      values: { speak: n.defenceSpeak, rethink: n.defenceRethink, changes: n.defenceChanges },
    },
    { key: 'rules.wrong' },
    s.finalGuess ? { key: 'rules.guess', values: { seconds: n.finalGuess } } : { key: 'rules.caught' },
    { key: 'rules.pointsCrew' },
    { key: s.finalGuess ? 'rules.pointsImposterGuess' : 'rules.pointsImposter' },
    s.matchTarget > 0 && { key: 'rules.target', values: { target: s.matchTarget } },
    s.seriesRounds > 0 && { key: 'rules.series', values: { rounds: s.seriesRounds } },
    ...EXTRAS.map((id) => s[id] && { key: `lobby.${id}GuestHint` }),
  ]
  return lines.filter((l) => l !== false)
}
