import assert from 'node:assert/strict'
import { test } from 'node:test'

import { disconnect, join, joinAll, makeRoom, send, sleepAndWake, startWithWords, submitAllClues } from './helpers/room-harness.ts'

const { QUIET_MS } = await import('../server/src/room.ts')

test('a lobby that slept knows everybody, and nobody is told anything', async () => {
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  await send(room, conns.get('ada')!, { type: 'SET_NEXT_WORDS', word: 'apple', imposterWord: 'orange' })
  const before = room.state
  const told = conns.get('bob')!.sent.length

  const woken = await sleepAndWake(room, storage)
  assert.deepEqual(woken.state, before)
  assert.equal(conns.get('bob')!.sent.length, told)
  assert.equal(woken.disconnectGrace.size, 0, 'nobody is counted as away')

  // The host is still the host, and the words are still there.
  await send(woken, conns.get('bob')!, { type: 'START_GAME' })
  assert.equal(woken.state.phase, 'lobby')
  await send(woken, conns.get('ada')!, { type: 'SET_GAME_SETTINGS', maxClueRounds: 1 })
  await send(woken, conns.get('ada')!, { type: 'START_GAME' })
  assert.equal(woken.state.phase, 'clue_write')
  assert.deepEqual([woken.state.word, woken.state.imposterWord].sort(), ['apple', 'orange'])
  woken.clearClueScheduling()
})

test('a table can sleep between clue rounds without losing the round', async () => {
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  await startWithWords(room, conns)
  await submitAllClues(room, conns, (id) => `clue${id}`)
  assert.equal(room.state.phase, 'clue_reveal')
  const woken = await sleepAndWake(room, storage)
  assert.deepEqual(woken.state, room.state)
  assert.deepEqual(woken.roundEvents, room.roundEvents)
  assert.deepEqual(woken.privateClues, room.privateClues)
})

test('somebody who leaves while it sleeps gets the usual time to come back', async (t) => {
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, ['ada', 'bob'])
  const woken = await sleepAndWake(room, storage)
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() })
  disconnect(woken, conns.get('bob')!)
  assert.ok(woken.state.players.bob.awayUntil)
  t.mock.timers.tick(46_000)
  assert.equal(woken.state.players.bob, undefined)
})

test('a removed player stays removed', async () => {
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  await send(room, conns.get('ada')!, { type: 'KICK_PLAYER', targetId: 'bob' })
  const woken = await sleepAndWake(room, storage)
  await send(woken, conns.get('bob')!, { type: 'SET_READY', ready: true })
  assert.equal(woken.state.players.bob, undefined)
})

test('new code in the middle of a round: sockets stay, and there is time left to write', async () => {
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  await startWithWords(room, conns)
  room.state.clueEndsAt = Date.now() - 1000
  room.saveSnapshot()
  room.clearClueScheduling()
  const woken = await sleepAndWake(room, storage)
  assert.equal(woken.state.phase, 'clue_write')
  assert.ok(woken.state.clueEndsAt > Date.now())
  assert.equal(conns.get('cat')!.lastState().clueEndsAt, woken.state.clueEndsAt, 'everybody hears the new end')
  await submitAllClues(woken, conns)
  assert.equal(woken.state.phase, 'clue_reveal')
})

test('the lobby waits for nothing that would keep it awake', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const room = makeRoom()
  const pending: number[] = []
  const later = room.later
  room.later = (work: () => void, ms: number) => {
    pending.push(ms)
    return later(work, ms)
  }
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  await send(room, conns.get('ada')!, { type: 'SET_WORD_PACK', packId: 'food' })
  assert.deepEqual(pending, [])
})

test('a sleeping table still sends everybody home after half an hour', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() })
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const ada = await join(room, 'ada')
  const wakes = room._alarmAt
  assert.equal(wakes, Date.now() + QUIET_MS)
  t.mock.timers.tick(30_000)
  await send(room, ada, { type: 'SET_WORD_PACK', packId: 'food' })
  assert.equal(room._alarmAt, wakes, 'a move soon after writes nothing')
  t.mock.timers.tick(60_000)
  await send(room, ada, { type: 'SET_WORD_PACK', packId: 'classic' })
  assert.equal(room._alarmAt, wakes + 90_000)
})
