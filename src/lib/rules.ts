import { TWO_IMPOSTER_MIN_PLAYERS, type GameSettings } from '../types/game.ts'

/** Must match server/src/game-rules.ts; tests/in-round-help.test.ts compares them. */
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

/** Must match server/src/game-rules.ts; tests/mode-matrix.test.ts compares what comes out. */
const CHAOS_MIN_PLAYERS = 3
const PLAIN_CREW = 2

export type RuleNote = { key: string; count?: number }

/** Why a rule does nothing, or less than it says, at this table. All rules may be on together (docs/GAME_MODES.md). */
export function ruleNotes(s: GameSettings, players: number): Partial<Record<(typeof RULE_SWITCHES)[number], RuleNote>> {
  const roles = (['roleDetective', 'roleJester', 'roleDecoy'] as const).filter((id) => s[id])
  const imposters = s.twoImposters && players >= TWO_IMPOSTER_MIN_PLAYERS ? 2 : 1
  const seats = Math.max(0, players - imposters - PLAIN_CREW)
  const roleNote: RuleNote | null =
    seats === 0 ? { key: 'lobby.rolesTooSmall' } : seats < roles.length ? { key: 'lobby.rolesSome', count: seats } : null
  return {
    ...(players < TWO_IMPOSTER_MIN_PLAYERS && { twoImposters: { key: 'lobby.twoImpostersTooSmall', count: players } }),
    ...(players < CHAOS_MIN_PLAYERS && { chaosRounds: { key: 'lobby.chaosTooSmall' } }),
    ...(roleNote && Object.fromEntries(roles.map((id) => [id, roleNote]))),
    ...(s.maxClueRounds === 1 && { newWordPairEachClueCycle: { key: 'lobby.newPairOneRound' } }),
  }
}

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
