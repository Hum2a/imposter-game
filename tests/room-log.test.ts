import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

import { disconnect, join, joinAll, makeRoom, restartRoom, send, startWithWords, submitAllClues } from './helpers/room-harness.ts'

type Line = Record<string, string | number>

function listen(t: TestContext) {
  const lines: Line[] = []
  const keep = (line: string) => void lines.push(JSON.parse(line))
  t.mock.method(console, 'log', keep)
  t.mock.method(console, 'warn', keep)
  return lines
}

test('a whole round can be followed from the log, and nothing private is in it', async (t) => {
  const lines = listen(t)
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  room.name = 'lobby-SECRET'
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  await startWithWords(room, conns, 'apple')
  await submitAllClues(room, conns, (id) => `clueof${id}`)
  await send(room, conns.get('ada')!, { type: 'CALL_VOTE' })
  if (room.state.phase !== 'voting') await send(room, conns.get('bob')!, { type: 'CALL_VOTE' })
  for (const [id, conn] of conns) await send(room, conn, { type: 'CAST_VOTE', targetId: id === 'ada' ? 'bob' : 'ada' })
  disconnect(room, conns.get('cat')!)
  await join(room, 'cat')
  room.clearClueScheduling()
  room.clearVoteScheduling()

  assert.ok(lines.every((l) => l.table === room.log.trace))
  const story = lines.map((l) => l.event)
  assert.deepEqual(story.slice(0, 7), ['join', 'join', 'join', 'phase', 'clue', 'clue', 'clue'].slice(0, 7))
  assert.deepEqual(lines.filter((l) => l.event === 'vote').map((l) => l.who), ['p1', 'p2', 'p3'])
  assert.deepEqual(lines.filter((l) => l.event === 'phase').map((l) => l.to).slice(0, 3), ['clue_write', 'clue_reveal', 'voting'])
  assert.deepEqual(lines.filter((l) => l.who === 'p3' && ['lost', 'back'].includes(l.event as string)).map((l) => l.event), ['lost', 'back'])
  const all = JSON.stringify(lines)
  for (const secret of ['SECRET', 'ada', 'bob', 'cat', 'apple', 'orange', 'clueof', 'seat-key']) {
    assert.ok(!all.includes(secret), secret)
  }

  const again = await restartRoom(storage)
  assert.equal(again.log.trace, room.log.trace, 'the story carries on after a restart')
  assert.deepEqual(lines.at(-1), { event: 'restart', level: 'warn', table: room.log.trace, phase: again.state.phase })
  for (const timer of [...room.disconnectGrace.values(), ...again.disconnectGrace.values()]) clearTimeout(timer)
  for (const r of [room, again]) {
    r.clearClueScheduling()
    r.clearVoteScheduling()
  }
})

test('sampling leaves out whole tables, but never a refusal', async (t) => {
  const lines = listen(t)
  const room = makeRoom({ LOG_SAMPLE: '0' })
  await join(room, 'ada')
  await join(room, 'ada', 'ada', 'somebody-elses-key-000000')
  assert.deepEqual(lines, [{ event: 'refused', level: 'warn', table: room.log.trace, code: 'SEAT_TAKEN', phase: 'lobby' }])
})

test('an emptied table starts a new story', async (t) => {
  listen(t)
  const room = makeRoom()
  const ada = await join(room, 'ada')
  const first = room.log.trace
  disconnect(room, ada)
  for (const timer of room.disconnectGrace.values()) clearTimeout(timer)
  room.state.players = {}
  await join(room, 'bob')
  assert.notEqual(room.log.trace, first)
  assert.deepEqual(room.log.memory().people, [['bob', 'p1']])
})
