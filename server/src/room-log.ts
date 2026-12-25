/**
 * What happened at a table, one JSON line each, for finding out why a room got stuck (docs/LOGS.md).
 * Never a name, word, clue, id, room code, token or address: the table is a random reference and people are p1, p2…
 */
export type LogEnv = {
  /** 0 to 1: how many tables keep their everyday lines. Warnings are always kept. */
  LOG_SAMPLE?: string
}
export type LogMemory = { trace: string; people: [string, string][] }

/** The parts of a room worth following. */
type Look = {
  phase: string
  round: number
  paused: boolean
  /** Who voted and who wrote a clue. Never for whom, or what. */
  voted: string[]
  wrote: string[]
  seats: number
}

/** Warnings: things that stop somebody playing, or should not happen. */
const WARN = new Set(['refused', 'restart', 'denied', 'hung_up'])

const newTrace = () => crypto.randomUUID().replaceAll('-', '').slice(0, 10)

export class RoomLog {
  trace = newTrace()
  private people = new Map<string, string>()
  private last: Look | null = null
  private phaseSince = Date.now()
  private readonly env: LogEnv

  constructor(env: LogEnv) {
    this.env = env
  }

  /** The table emptied: the next people are a new story. */
  renew() {
    this.trace = newTrace()
    this.people.clear()
    this.last = null
    this.phaseSince = Date.now()
  }

  memory = (): LogMemory => ({ trace: this.trace, people: [...this.people] })

  /** `woke`: the table only slept, which is nothing to write down. */
  restore(kept: LogMemory | undefined, phase: string, woke = false) {
    if (kept) {
      this.trace = kept.trace
      this.people = new Map(kept.people)
    }
    if (!woke) this.write('restart', { phase })
  }

  /** p1 for the first person this table saw, p2 for the next. */
  private tag(id: string): string {
    if (!this.people.has(id)) this.people.set(id, `p${this.people.size + 1}`)
    return this.people.get(id)!
  }

  /** Whole tables are kept or left out, so a story never has holes. */
  private kept(): boolean {
    const share = Number(this.env.LOG_SAMPLE?.trim() || 1)
    return parseInt(this.trace.slice(0, 4), 16) / 0x1_0000 < (Number.isNaN(share) ? 1 : share)
  }

  private write(event: string, more: Record<string, string | number | boolean>) {
    const warn = WARN.has(event)
    if (!warn && !this.kept()) return
    const line = JSON.stringify({ event, level: warn ? 'warn' : 'info', table: this.trace, ...more })
    if (warn) console.warn(line)
    else console.log(line)
  }

  about(event: 'join' | 'back' | 'moved' | 'watching' | 'lost' | 'left', id: string, phase: string) {
    this.write(event, { who: this.tag(id), phase })
  }

  /** `code` is one of ours, never something typed. */
  refused(code: string, phase: string) {
    this.write('refused', { code, phase })
  }

  /** `type` is a message from our own list. */
  denied(type: string, phase: string) {
    this.write('denied', { type, phase })
  }

  hungUp(why: 'flood' | 'nonsense', phase: string) {
    this.write('hung_up', { why, phase })
  }

  /** Compares with last time and writes what changed. */
  look(now: Look) {
    const before = this.last
    this.last = now
    if (!before) return
    // The last clue or vote ends its phase, so it comes first.
    for (const [event, is, was] of [['clue', now.wrote, before.wrote], ['vote', now.voted, before.voted]] as const) {
      for (const id of is) if (!was.includes(id)) this.write(event, { who: this.tag(id), done: is.length, seats: now.seats })
    }
    if (now.phase !== before.phase || now.round !== before.round) {
      this.write('phase', {
        from: before.phase,
        to: now.phase,
        round: now.round,
        seats: now.seats,
        seconds: Math.round((Date.now() - this.phaseSince) / 1000),
      })
      this.phaseSince = Date.now()
    }
    if (now.paused !== before.paused) this.write(now.paused ? 'pause' : 'resume', { phase: now.phase })
  }
}
