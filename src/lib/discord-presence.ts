import type { GameState } from '@/types/game'

/**
 * What friends see on somebody's Discord profile. Only the phase, the round and
 * how many are playing: no names, words or roles, and nothing that differs
 * between players at the same table.
 */
export function presenceOf(
  game: Pick<GameState, 'phase' | 'round' | 'players'>,
  t: { (key: string): string; (key: string, values: Record<string, unknown>): string }
): { details: string; state: string } {
  const count = Object.values(game.players).filter((p) => !p.isBot && !p.isSpectator).length
  const players = t('presence.players', { count })
  return {
    details: t(`presence.${game.phase}`),
    state: game.phase === 'lobby' ? players : t('presence.round', { round: game.round, players }),
  }
}
