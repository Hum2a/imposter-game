import { SKIP, type Replay, type ReplayEvent } from '../../server/src/replay-data.ts'
import { gameServerUrl } from './room-preview.ts'

export { makeReplay } from '../../server/src/replay-data.ts'
export { SKIP, type Replay, type ReplayEvent }

/** The table after some number of events. Keys are places in `replay.players`. */
export type ReplayFrame = {
  clues: Record<number, string>
  /** Suspicion marks. */
  marks: Record<number, number>
  /** Accuser to target: a mark while clues are out, then votes. */
  pointing: Record<number, number>
  /** Everything is out in the open. */
  told: boolean
}

export function frameAt(replay: Replay, step: number): ReplayFrame {
  const f: ReplayFrame = { clues: {}, marks: {}, pointing: {}, told: false }
  for (const e of replay.events.slice(0, step + 1)) {
    if (e.kind === 'phase' && e.phase === 'clue_write') {
      f.clues = {}
      f.marks = {}
      f.pointing = {}
    } else if (e.kind === 'phase' && e.phase === 'voting') f.pointing = {}
    else if (e.kind === 'reveal') f.told = true
    if (e.player === undefined) continue
    if (e.kind === 'clue') f.clues[e.player] = e.text ?? ''
    if (typeof e.target !== 'number') {
      if (e.kind === 'vote') delete f.pointing[e.player]
      continue
    }
    if (e.kind === 'suspect' || e.kind === 'vote') f.pointing[e.player] = e.target
    if (e.kind === 'suspect') f.marks[e.target] = (f.marks[e.target] ?? 0) + 1
    if (e.kind === 'unsuspect') {
      f.marks[e.target] = Math.max(0, (f.marks[e.target] ?? 0) - 1)
      if (f.pointing[e.player] === e.target) delete f.pointing[e.player]
    }
  }
  return f
}

/** One line of the story. */
export function eventLabel(
  event: ReplayEvent,
  replay: Replay,
  t: { (key: string): string; (key: string, opts: Record<string, unknown>): string }
): string {
  const nameOf = (place: number | typeof SKIP | undefined) =>
    (typeof place === 'number' && replay.players[place]?.name) || t('replay.someone')
  const name = nameOf(event.player)
  switch (event.kind) {
    case 'phase':
      if (event.phase === 'clue_write') return t('reveal.timelinePhaseClueWrite', { cycle: event.cycle ?? 1 })
      if (event.phase === 'clue_reveal') return t('reveal.timelinePhaseClueReveal', { cycle: event.cycle ?? 1 })
      if (event.phase === 'discussion') return t('reveal.timelinePhaseDiscussion')
      if (event.phase === 'defence') return t('reveal.timelinePhaseDefence')
      if (event.phase === 'final_guess') return t('reveal.timelinePhaseFinalGuess')
      return t('reveal.timelinePhaseVoting')
    case 'clue':
      return event.text ? t('reveal.timelineClue', { name, clue: event.text }) : t('reveal.timelineNoClue', { name })
    case 'suspect':
      return t('replay.suspect', { name, target: nameOf(event.target) })
    case 'unsuspect':
      return t('replay.unsuspect', { name, target: nameOf(event.target) })
    case 'call_vote':
      return t('reveal.timelineCallVote', { name })
    case 'vote':
      return event.target === SKIP
        ? t('reveal.timelineVoteSkip', { name })
        : t('reveal.timelineVote', { name, target: nameOf(event.target) })
    case 'timeout':
      return t(event.phase === 'voting' ? 'reveal.timelineTimeoutVote' : 'reveal.timelineTimeoutClue')
    case 'final_guess':
      return event.text ? t('reveal.finalGuessMade', { name, guess: event.text }) : t('reveal.finalGuessTimeout', { name })
    case 'defence':
      return event.text ? t('reveal.timelineDefence', { name, text: event.text }) : t('reveal.timelineNoDefence', { name })
    case 'skip_return':
      return t('reveal.timelineSkipReturn')
    default:
      if (event.voided) return t('reveal.timelineRevealVoid')
      if (event.special === 'twist') return t('reveal.timelineRevealTwist')
      if (event.special === 'jester_won') return t('reveal.jesterWon')
      return t(event.winner === 'crew' ? 'reveal.timelineRevealCrew' : 'reveal.timelineRevealImposter')
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Null for anything that could not be shown. */
export function parseReplay(v: unknown): Replay | null {
  if (!isRecord(v) || !Array.isArray(v.players) || !Array.isArray(v.events) || v.events.length === 0) return null
  if (typeof v.word !== 'string' || typeof v.imposterWord !== 'string' || typeof v.round !== 'number') return null
  if (!v.players.every((p) => isRecord(p) && typeof p.name === 'string' && typeof p.face === 'string')) return null
  if (!v.events.every((e) => isRecord(e) && typeof e.kind === 'string')) return null
  return v as unknown as Replay
}

export const replayUrl = (origin: string, id: string) => `${origin}/replay/${id}`

export function replayIdFromPath(pathname: string): string | null {
  return /^\/replay\/([0-9a-f]{32})\/?$/.exec(pathname)?.[1] ?? null
}

/** Null when it has run out, was taken down or never was. Throws when the server cannot be reached. */
export async function fetchReplay(id: string): Promise<{ replay: Replay; expiresAt: number } | null> {
  const server = gameServerUrl()
  if (!server) return null
  const res = await fetch(`${server}/replays/${id}`, { signal: AbortSignal.timeout(8_000) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`replay ${res.status}`)
  const body = (await res.json()) as { replay?: unknown; expiresAt?: unknown }
  const replay = parseReplay(body.replay)
  return replay && typeof body.expiresAt === 'number' ? { replay, expiresAt: body.expiresAt } : null
}
