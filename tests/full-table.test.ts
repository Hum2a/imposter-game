import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connect, disconnect, join, joinAll, makeRoom, send } from './helpers/room-harness.ts'

const { MAX_SEATS, MAX_SOCKETS, QUIET_MS } = await import('../server/src/room.ts')
const errors = (c: { sent: string[] }) => c.sent.map((s) => JSON.parse(s)).filter((m) => m.type === 'ERROR').map((m) => m.code)
const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`)

test('a full table turns people away until a chair is free, and never locks its own players out', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, people(MAX_SEATS))
  const seen = conns.get('p1')!.sent.length
  const late = await join(room, 'late')
  assert.deepEqual(errors(late), ['FULL'])
  assert.equal(room._conns.includes(late), false, 'the socket is closed')
  assert.equal(room.state.players.late, undefined)
  assert.equal(conns.get('p1')!.sent.length, seen, 'the table does not notice')

  disconnect(room, conns.get('p3')!)
  assert.deepEqual(errors(await join(room, 'p3')), [], 'a dropped player gets back in')

  await send(room, conns.get('p0')!, { type: 'ADD_BOT' })
  assert.equal(Object.keys(room.state.players).length, MAX_SEATS)

  await send(room, conns.get('p0')!, { type: 'KICK_PLAYER', targetId: 'p5' })
  assert.deepEqual(errors(await join(room, 'late')), [])
  assert.ok(room.state.players.late)
})

test('sockets that never sit down run out too', () => {
  const room = makeRoom()
  for (let i = 0; i < MAX_SOCKETS; i++) assert.deepEqual(errors(connect(room)), [])
  assert.deepEqual(errors(connect(room)), ['FULL'])
  assert.equal(room._conns.length, MAX_SOCKETS)
})

test('a table nobody touches goes to sleep, and one that is played does not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b'])
  t.mock.timers.tick(QUIET_MS - 1000)
  await send(room, conns.get('b')!, { type: 'SET_READY', ready: true })
  t.mock.timers.tick(QUIET_MS - 1000)
  assert.equal(room._conns.length, 2, 'somebody made a move')
  // A forgotten tab that drops and comes back is not a move.
  disconnect(room, conns.get('a')!)
  const back = await join(room, 'a')
  t.mock.timers.tick(2000)
  assert.deepEqual(errors(back), ['QUIET'])
  assert.equal(room._conns.length, 0)

  const again = await join(room, 'a')
  t.mock.timers.tick(QUIET_MS - 1000)
  assert.deepEqual(errors(again), [], 'the code works again, with a full half hour')
})
