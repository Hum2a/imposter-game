import type { GameState } from '@/types/game'
import { VOTE_SKIP_VALUE } from '../types/game.ts'

export type Announcement = {
  kind: 'phase' | 'count'
  key: string
  values?: Record<string, string | number>
  /** At reveal: who got how many votes, most accused first. The caller words it. */
  tally?: { name: string | null; votes: number }[]
}

type Told = Pick<GameState, 'phase' | 'players'> & Partial<GameState>

const playing = (s: Told) => Object.values(s.players).filter((p) => !p.isSpectator)

function progress(s: Told): [done: number, total: number] | null {
  const seats = playing(s)
  if (s.phase === 'clue_write') return [seats.filter((p) => s.cluesSubmitted?.[p.id]).length, seats.length]
  if (s.phase === 'voting') return [seats.filter((p) => p.hasVoted).length, seats.length]
  return null
}

/** What a screen reader should hear when the table goes from one state to the next, if anything. */
export function announcement(before: Told | null, now: Told, myId: string): Announcement | null {
  if (!before) return null
  if (before.phase !== now.phase) return phaseChange(before, now, myId)
  const [was, is] = [progress(before), progress(now)]
  // Turn order names whose go it is instead.
  if (!was || !is || is[0] <= was[0] || (now.phase === 'clue_write' && now.currentTurnId)) return null
  return {
    kind: 'count',
    key: now.phase === 'voting' ? 'announce.votesIn' : 'announce.cluesIn',
    values: { done: is[0], total: is[1] },
  }
}

function phaseChange(before: Told, now: Told, myId: string): Announcement {
  const phase = (key: string, values?: Announcement['values']): Announcement => ({ kind: 'phase', key: `announce.${key}`, values })
  switch (now.phase) {
    case 'clue_write':
      return before.phase === 'lobby' || before.phase === 'reveal'
        ? phase('round', { round: now.round ?? 1 })
        : phase('skipped')
    case 'defence':
      return now.defendantId === myId
        ? phase('defenceYou')
        : phase('defence', { name: now.players[now.defendantId ?? '']?.name ?? '' })
    case 'final_guess':
      return now.accusedId === myId
        ? phase('guessYou')
        : phase('guess', { name: now.players[now.accusedId ?? '']?.name ?? '' })
    case 'reveal': {
      const counts = new Map<string, number>()
      for (const target of Object.values(now.votes ?? {})) counts.set(target, (counts.get(target) ?? 0) + 1)
      const tally = [...counts]
        .sort((a, b) => b[1] - a[1])
        .map(([id, votes]) => ({ name: id === VOTE_SKIP_VALUE ? null : (now.players[id]?.name ?? null), votes }))
      return tally.length > 0 ? { ...phase('votes'), tally } : phase('over')
    }
    default:
      return phase(now.phase)
  }
}
