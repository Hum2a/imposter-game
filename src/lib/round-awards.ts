import type { GameState, Player } from '@/types/game'

export type Outcome = 'won' | 'lost' | 'neutral'
export type Award = { id: 'sharp' | 'herring' | 'smooth'; names: string[] }

type Round = Pick<GameState, 'players' | 'votes' | 'winner' | 'revealReason'>

/** How the round went for one player. Spectators and rounds nobody won stay neutral. */
export function outcomeFor(me: Player | undefined, { winner, revealReason }: Round): Outcome {
  if (!me || me.isSpectator) return 'neutral'
  if (revealReason === 'jester_won') return me.role === 'jester' ? 'won' : 'lost'
  if (!winner) return 'neutral'
  // The decoy wins and loses with the imposters.
  const side = me.isImposter || me.role === 'decoy' ? 'imposter' : 'crew'
  return side === winner ? 'won' : 'lost'
}

/** Small prizes for a finished round, from the votes alone. None for twists or abandoned rounds. */
export function roundAwards({ players, votes, winner }: Round): Award[] {
  if (!winner) return []
  const everyone = Object.values(players).filter((p) => !p.isSpectator)
  const imposters = everyone.filter((p) => p.isImposter)
  const crew = everyone.filter((p) => !p.isImposter)
  if (imposters.length === 0 || crew.length === 0) return []
  const against = (id: string) => Object.values(votes).filter((target) => target === id).length

  const sharp = crew.filter((p) => players[votes[p.id] ?? '']?.isImposter)
  const most = Math.max(...crew.map((p) => against(p.id)))
  const herring = most >= 2 ? crew.filter((p) => against(p.id) === most) : []
  const smooth = Object.keys(votes).length > 0 ? imposters.filter((p) => against(p.id) === 0) : []

  const awards: [Award['id'], Player[]][] = [
    ['sharp', sharp],
    ['smooth', smooth],
    ['herring', herring],
  ]
  return awards.filter(([, who]) => who.length > 0).map(([id, who]) => ({ id, names: who.map((p) => p.name) }))
}
