/**
 * A round that can be watched back. No imports, because the client uses this
 * file too: the table's own replay and a shared one are made the same way.
 */

export const SKIP = 'skip'

export type ReplayPlayer = {
  name: string
  /** A drawn face (`s:20314`), or empty. Never a photo. */
  face: string
  imposter: boolean
}

/** The room's timeline, with players as their place in `players`. */
export type ReplayEvent = {
  kind: string
  phase?: string
  player?: number
  target?: number | typeof SKIP
  text?: string
  cycle?: number
  winner?: 'crew' | 'imposter'
  voided?: boolean
  special?: string
}

export type Replay = {
  round: number
  players: ReplayPlayer[]
  events: ReplayEvent[]
  word: string
  imposterWord: string
}

type Source = {
  round: number
  word: string
  imposterWord: string
  players: Record<string, { id: string; name: string; avatar?: string | null; isImposter?: boolean; isSpectator?: boolean }>
  gone?: { id: string; name: string }[]
}
type SourceEvent = {
  seq: number
  kind: string
  phase?: string
  playerId?: string
  targetId?: string
  clue?: string
  cycle?: number
  winner?: 'crew' | 'imposter'
  voided?: boolean
  special?: string
}

/** Made from a finished round. Leaves out account ids, photos and the room. */
export function makeReplay(game: Source, events: readonly SourceEvent[], skipValue: string): Replay {
  const seated = [
    ...Object.values(game.players).filter((p) => !p.isSpectator),
    // Left part way through: their clues still happened.
    ...(game.gone ?? []).filter((g) => !Object.hasOwn(game.players, g.id)).map((g) => ({ ...g, avatar: '', isImposter: false })),
  ]
  const place = new Map(seated.map((p, i) => [p.id, i]))
  return {
    round: game.round,
    players: seated.map((p) => ({
      name: p.name,
      face: /^s:\d{5}$/.test(p.avatar ?? '') ? p.avatar! : '',
      imposter: p.isImposter === true,
    })),
    events: [...events]
      .sort((a, b) => a.seq - b.seq)
      .map((e) => {
        const player = place.get(e.playerId ?? '')
        const target = e.targetId === skipValue ? SKIP : place.get(e.targetId ?? '')
        return {
          kind: e.kind,
          ...(e.phase ? { phase: e.phase } : {}),
          ...(player !== undefined ? { player } : {}),
          ...(target !== undefined ? { target } : {}),
          ...(e.clue ? { text: e.clue } : {}),
          ...(e.cycle ? { cycle: e.cycle } : {}),
          ...(e.winner ? { winner: e.winner } : {}),
          ...(e.voided ? { voided: true } : {}),
          ...(e.special ? { special: e.special } : {}),
        }
      }),
    word: game.word,
    imposterWord: game.imposterWord,
  }
}
