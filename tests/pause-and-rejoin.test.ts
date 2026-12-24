import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import { addRecentRoom, clearRecentRooms, readRecentRooms } from '../src/lib/recent-rooms.ts'
import {
  disconnect,
  join,
  joinAll,
  makeRoom,
  restartRoom,
  send,
  startWithWords,
  submitAllClues,
  type FakeConnection,
  type Room,
} from './helpers/room-harness.ts'

/** Runs with fake time, and always puts the real clock back. */
const timed = (name: string, body: () => Promise<void>) =>
  test(name, async () => {
    mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
    try {
      await body()
    } finally {
      mock.timers.reset()
    }
  })

async function table(ids = ['a', 'b', 'c', 'd'], storage?: Map<string, string>) {
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, ids)
  await startWithWords(room, conns)
  return { room, conns, host: conns.get('a')! }
}
const left = (room: Room, field: string) =>
  room.state[field] - (room.state.pausedAt ?? Date.now())

timed('a pause freezes the clock for everyone, and play waits', async () => {
  const { room, conns, host } = await table()
  mock.timers.tick(5_000)
  const before = left(room, 'clueEndsAt')
  await send(room, conns.get('b')!, { type: 'PAUSE' })
  assert.equal(room.state.pausedAt, null, 'only the host can pause')

  await send(room, host, { type: 'PAUSE' })
  for (const c of conns.values()) assert.equal(typeof c.lastState().pausedAt, 'number')
  mock.timers.tick(120_000)
  assert.equal(room.state.phase, 'clue_write')
  assert.equal(left(room, 'clueEndsAt'), before)
  await send(room, conns.get('b')!, { type: 'SUBMIT_CLUE', text: 'early' })
  assert.deepEqual(room.privateClues, {})

  await send(room, host, { type: 'RESUME' })
  assert.equal(left(room, 'clueEndsAt'), before)
  mock.timers.tick(before - 1)
  assert.equal(room.state.phase, 'clue_write')
  mock.timers.tick(1)
  assert.equal(room.state.phase, 'clue_reveal')
})

timed('pauses add up to five minutes a round, then the clock restarts by itself', async () => {
  const { room, host } = await table()
  await send(room, host, { type: 'PAUSE' })
  mock.timers.tick(4 * 60_000)
  await send(room, host, { type: 'RESUME' })
  await send(room, host, { type: 'PAUSE' })
  mock.timers.tick(59_000)
  assert.notEqual(room.state.pausedAt, null)
  mock.timers.tick(1_000)
  assert.equal(room.state.pausedAt, null)
  assert.equal(host.lastState().canPause, false)
  await send(room, host, { type: 'PAUSE' })
  assert.equal(room.state.pausedAt, null, 'no pause time left')
})

timed('extra time works once per phase, also while paused', async () => {
  const { room, conns, host } = await table()
  const before = left(room, 'clueEndsAt')
  await send(room, conns.get('b')!, { type: 'EXTEND_CLOCK' })
  assert.equal(left(room, 'clueEndsAt'), before)
  await send(room, host, { type: 'EXTEND_CLOCK' })
  await send(room, host, { type: 'EXTEND_CLOCK' })
  assert.equal(left(room, 'clueEndsAt'), before + 30_000)
  assert.equal(host.lastState().canExtend, false)

  await submitAllClues(room, conns)
  await send(room, host, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'voting')
  const vote = left(room, 'voteEndsAt')
  await send(room, host, { type: 'PAUSE' })
  await send(room, host, { type: 'EXTEND_CLOCK' })
  assert.equal(left(room, 'voteEndsAt'), vote + 30_000)
  await send(room, host, { type: 'RESUME' })
  mock.timers.tick(vote + 29_999)
  assert.equal(room.state.phase, 'voting')
  mock.timers.tick(1)
  assert.notEqual(room.state.phase, 'voting')
})

timed('the clock restarts when the host drops, and after a server restart', async () => {
  const storage = new Map<string, string>()
  const { room, host } = await table(undefined, storage)
  await send(room, host, { type: 'PAUSE' })
  mock.timers.tick(10_000)
  const again = await restartRoom(storage)
  assert.equal(again.state.pausedAt, null)
  assert.ok(left(again, 'clueEndsAt') >= 20_000)

  disconnect(room, host)
  assert.equal(room.state.pausedAt, null)
})

timed('the table sees who is reconnecting, and who is gone', async () => {
  const { room, conns, host } = await table()
  const { crewIds } = { crewIds: Object.keys(room.state.players) }
  const dropped = crewIds.find((id) => id !== 'a' && !room.state.players[id].isImposter)!
  const seen = () => host.lastState().players[dropped]
  assert.equal(seen().awayUntil, undefined)

  disconnect(room, conns.get(dropped)!)
  assert.equal(seen().awayUntil, Date.now() + 45_000)
  await join(room, dropped)
  assert.equal(seen().awayUntil, undefined)

  // The seat is held for as long as the table is paused.
  await send(room, host, { type: 'PAUSE' })
  disconnect(room, room._conns.at(-1))
  mock.timers.tick(100_000)
  assert.ok(seen(), 'still has a seat')
  await send(room, host, { type: 'RESUME' })
  assert.equal(seen().awayUntil, Date.now() + 45_000)
  mock.timers.tick(45_000)
  assert.equal(seen(), undefined)
  assert.deepEqual(host.lastState().gone, [{ id: dropped, name: dropped }])
})

test('the host picks the next pack at reveal without changing this round', async () => {
  const { room, conns, host } = await table(['a', 'b', 'c'])
  const imposterId = Object.keys(room.state.players).find((id) => room.state.players[id].isImposter)!
  await submitAllClues(room, conns)
  await send(room, host, { type: 'CALL_VOTE' })
  for (const [id, c] of conns) {
    const targetId = id === imposterId ? [...conns.keys()].find((x) => x !== id) : imposterId
    await send(room, c, { type: 'CAST_VOTE', targetId })
  }
  assert.equal(room.state.phase, 'reveal')
  const pack = room.state.wordPackId
  await send(room, conns.get('b')!, { type: 'SET_WORD_PACK', packId: 'food' })
  await send(room, host, { type: 'SET_WORD_PACK', packId: 'nope' })
  assert.equal(room.state.nextPackId, null)
  await send(room, host, { type: 'SET_WORD_PACK', packId: 'food' })
  assert.equal(conns.get('b')!.lastState().nextPackId, 'food')
  assert.equal(room.state.wordPackId, pack)
  await send(room, host, { type: 'NEXT_ROUND' })
  assert.equal(room.state.wordPackId, 'food')
  assert.equal(room.state.nextPackId, null)
})

test('an invite preview gives away no more than joining would', async () => {
  const room: Room = makeRoom()
  const ask = async () => (await room.onRequest(new Request('http://x.test/'))).json()
  assert.deepEqual(await ask(), { open: false })
  const conns: Map<string, FakeConnection> = await joinAll(room, ['a', 'b', 'c'])
  await send(room, conns.get('a')!, { type: 'ADD_BOT' })
  assert.deepEqual(await ask(), { open: true, players: 3, host: 'a', playing: false })
  await send(room, conns.get('b')!, { type: 'SET_INVITE_PREVIEW', on: false })
  assert.equal((await ask()).host, 'a', 'only the host can turn it off')
  await send(room, conns.get('a')!, { type: 'SET_INVITE_PREVIEW', on: false })
  assert.deepEqual(await ask(), { open: true })
  assert.equal(room.onRequest(new Request('http://x.test/', { method: 'POST' })).status, 405)
})

const store = new Map<string, string>()
beforeEach(() => store.clear())
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  },
})

test('recent tables keep the last five, newest first, and can be cleared', () => {
  for (const [i, c] of ['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE', 'FFFF', 'CCCC'].entries()) {
    addRecentRoom(c, i)
  }
  assert.deepEqual(
    readRecentRooms().map((r) => r.code),
    ['CCCC', 'FFFF', 'EEEE', 'DDDD', 'BBBB']
  )
  clearRecentRooms()
  assert.deepEqual(readRecentRooms(), [])
  store.set('imposter-recent-rooms', '[{"code":"../evil","at":1},null,{"code":"GOOD","at":2}]')
  assert.deepEqual(readRecentRooms(), [{ code: 'GOOD', at: 2 }])
})
