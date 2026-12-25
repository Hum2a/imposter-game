/**
 * In-memory harness for driving `ImposterRoom` in unit tests.
 * Registers the partyserver stub loader, then imports the real room.ts.
 * No production code changes are needed for testability.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- test harness drives untyped server state */
import { register } from 'node:module'

register('./partyserver-stub-loader.mjs', import.meta.url)

const { ImposterRoom } = (await import('../../server/src/room.ts')) as any

export interface FakeConnection {
  id: string
  sent: string[]
  /** What the server wrote on the socket. It outlives a sleep. */
  state: unknown
  setState(state: unknown): void
  send(message: string): void
  close(code?: number, reason?: string): void
  /** Every parsed state snapshot this connection has received. */
  states(): Record<string, any>[]
  lastState(): Record<string, any>
}

export type Room = any

export function makeRoom(
  env: Record<string, string> = {},
  storage: Map<string, string> = new Map()
): Room {
  const ctx = {
    storage: {
      get: async (key: string) => storage.get(key) ?? null,
      put: async (key: string, value: string) => {
        storage.set(key, value)
      },
      setAlarm: async (at: number) => {
        clearTimeout(room._alarm)
        room._alarmAt = at
        room._alarm = setTimeout(() => room.onAlarm(), at - Date.now())
        room._alarm.unref?.()
      },
      deleteAlarm: async () => clearTimeout(room._alarm),
      deleteAll: async () => {
        clearTimeout(room._alarm)
        storage.clear()
      },
    },
  }
  const room: Room = new ImposterRoom(ctx, env)
  // Long waits must not keep the test run alive.
  const later = room.later.bind(room)
  room.later = (work: () => void, ms: number) => {
    const timer = later(work, ms)
    if (ms > 4 * 60_000) timer.unref?.()
    return timer
  }
  return room
}

/** For tests that end mid-round: a room whose clocks never tick, so the test run can finish. */
export function makeStillRoom(env: Record<string, string> = {}): Room {
  const room = makeRoom(env)
  room.later = () => null
  return room
}

let connSeq = 0

export function connect(room: Room): FakeConnection {
  connSeq += 1
  const conn: FakeConnection = {
    id: `conn-${connSeq}`,
    sent: [],
    state: null,
    setState(state: unknown) {
      conn.state = state
    },
    send(message: string) {
      conn.sent.push(message)
    },
    close() {
      if (room._conns.includes(conn)) disconnect(room, conn)
    },
    states() {
      return conn.sent
        .map((raw) => {
          try {
            return JSON.parse(raw) as Record<string, any>
          } catch {
            return null
          }
        })
        .filter((s): s is Record<string, any> => s !== null && typeof s.phase === 'string')
    },
    lastState() {
      const all = conn.states()
      if (all.length === 0) throw new Error('connection received no state')
      return all[all.length - 1]!
    },
  }
  room._conns.push(conn)
  room.onConnect(conn)
  return conn
}

export async function send(
  room: Room,
  conn: FakeConnection,
  message: Record<string, unknown>
): Promise<void> {
  await room.onMessage(conn, JSON.stringify(message))
}

/** Long enough for the server to accept, even for one-letter test ids. */
export const seatKeyFor = (userId: string) => `seat-key-for-${userId}`.padEnd(24, '-')

export async function join(
  room: Room,
  userId: string,
  name = userId,
  /** The browser's seat secret; the same user keeps the same one. */
  seatKey: string | undefined = seatKeyFor(userId)
): Promise<FakeConnection> {
  const conn = connect(room)
  await send(room, conn, { type: 'JOIN', userId, name, avatar: '', seatKey })
  return conn
}

/** A new room object over the same storage, as after a deploy or eviction. */
export async function restartRoom(storage: Map<string, string>): Promise<Room> {
  const room = makeRoom({}, storage)
  await room.onStart()
  return room
}

/** The room falls asleep and wakes: its memory is gone, its sockets are not. */
export async function sleepAndWake(room: Room, storage: Map<string, string>, env: Record<string, string> = {}): Promise<Room> {
  await new Promise((done) => setImmediate(done))
  const woken = makeRoom(env, storage)
  woken.name = room.name
  woken._conns = room._conns
  clearTimeout(room._alarm)
  if (room._alarmAt) void woken.ctx.storage.setAlarm(room._alarmAt)
  await woken.onStart()
  return woken
}

/** Drop a connection the way the runtime does (starts the 45s grace). */
export function disconnect(room: Room, conn: FakeConnection): void {
  room._conns = room._conns.filter((c: FakeConnection) => c !== conn)
  room.onClose(conn)
}

/** Join the given players (first becomes host) and return their connections. */
export async function joinAll(
  room: Room,
  userIds: string[]
): Promise<Map<string, FakeConnection>> {
  const conns = new Map<string, FakeConnection>()
  for (const id of userIds) conns.set(id, await join(room, id))
  return conns
}

/**
 * Start a game with a known custom pair so tests can assert on the exact
 * crew/imposter words. Returns who the imposter is (from server state —
 * tests may look; clients must not be able to).
 */
export async function startWithWords(
  room: Room,
  conns: Map<string, FakeConnection>,
  word = 'apple',
  imposterWord = 'orange',
  /** Off by default so vote tests end at the vote; final-guess tests turn it on. */
  finalGuess = false
): Promise<{ imposterId: string; crewIds: string[] }> {
  const hostId = room.state.hostId as string
  const host = conns.get(hostId)!
  await send(room, host, { type: 'SET_GAME_SETTINGS', finalGuess })
  await send(room, host, { type: 'SET_NEXT_WORDS', word, imposterWord })
  await send(room, host, { type: 'START_GAME' })
  const players = Object.values(room.state.players) as { id: string; isImposter: boolean }[]
  const imposterId = players.find((p) => p.isImposter)!.id
  const crewIds = players.filter((p) => !p.isImposter).map((p) => p.id)
  return { imposterId, crewIds }
}

/** Drive clue_write to completion by submitting a clue for every player. */
export async function submitAllClues(
  room: Room,
  conns: Map<string, FakeConnection>,
  clueFor: (userId: string) => string = () => 'round'
): Promise<void> {
  for (const [userId, conn] of conns) {
    if (room.state.players[userId]?.isSpectator) continue
    await send(room, conn, { type: 'SUBMIT_CLUE', text: clueFor(userId) })
  }
}
