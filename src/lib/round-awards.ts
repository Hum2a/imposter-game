import type { GameState, Player } from '@/types/game'

export type Outcome = 'won' | 'lost' | 'neutral'
export type Award = {
  id: 'detective' | 'suspicious' | 'clue' | 'smooth'
  /** More than one is a tie, shared. */
  names: string[]
  /** The winning clue, when one person has the clue award. */
  clue?: string
}

type Round = Pick<GameState, 'players' | 'votes' | 'winner' | 'revealReason'> &
  Partial<Pick<GameState, 'suspicion' | 'pointing' | 'revealedClues'>>

/** How the round went for one player. Spectators and rounds nobody won stay neutral. */
export function outcomeFor(me: Player | undefined, { winner, revealReason }: Round): Outcome {
  if (!me || me.isSpectator) return 'neutral'
  if (revealReason === 'jester_won') return me.role === 'jester' ? 'won' : 'lost'
  if (!winner) return 'neutral'
  // The decoy wins and loses with the imposters.
  const side = me.isImposter || me.role === 'decoy' ? 'imposter' : 'crew'
  return side === winner ? 'won' : 'lost'
}

/** The one or more with the highest score. */
function top(players: Player[], score: (p: Player) => number): Player[] {
  const best = Math.max(...players.map(score))
  return players.filter((p) => score(p) === best)
}

/**
 * Small prizes for a finished round, from its clues, marks of suspicion and votes.
 * None for twists or abandoned rounds.
 */
export function roundAwards({ players, votes, winner, suspicion = {}, pointing = {}, revealedClues = {} }: Round): Award[] {
  if (!winner) return []
  const everyone = Object.values(players).filter((p) => !p.isSpectator)
  const imposters = everyone.filter((p) => p.isImposter)
  const crew = everyone.filter((p) => !p.isImposter)
  if (imposters.length === 0 || crew.length === 0) return []
  const votesFor = (p: Player) => Object.values(votes).filter((target) => target === p.id).length
  // One person can add several marks, so they only settle what votes leave level.
  const heat = (p: Player) => votesFor(p) + Math.min(suspicion[p.id] ?? 0, 99) / 100
  const spotted = (target: string | undefined) => players[target ?? '']?.isImposter === true

  // Voted for an imposter. Whoever also pointed at one while the clues were out was sharper still.
  const right = crew.filter((p) => spotted(votes[p.id]))
  const detective = right.length > 0 ? top(right, (p) => Number(spotted(pointing[p.id]))) : []

  const hottest = top(everyone, heat)
  const suspicious = votesFor(hottest[0]!) >= 2 ? hottest : []

  // The crew clue that drew the least heat. No award when half the table got away with theirs.
  const clued = crew.filter((p) => revealedClues[p.id])
  const cool = clued.length > 0 ? top(clued, (p) => -heat(p)) : []
  const best = cool.length > 0 ? top(cool, (p) => Number(spotted(votes[p.id]))) : []
  const clue = best.length <= 2 && heat(hottest[0]!) > (best[0] ? heat(best[0]) : 0) ? best : []

  const smooth = Object.keys(votes).length > 0 ? imposters.filter((p) => votesFor(p) === 0) : []

  const awards: [Award['id'], Player[]][] = [
    ['detective', detective],
    ['suspicious', suspicious],
    ['clue', clue],
    ['smooth', smooth],
  ]
  return awards
    .filter(([, who]) => who.length > 0)
    .map(([id, who]) => ({
      id,
      names: who.map((p) => p.name),
      ...(id === 'clue' && who.length === 1 ? { clue: revealedClues[who[0]!.id] } : {}),
    }))
}

/** "Ada, Bob, Cat +2": long ties stay on one line. */
export const awardNames = ({ names }: Award): string =>
  names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '')
