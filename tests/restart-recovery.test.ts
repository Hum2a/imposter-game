import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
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

const IDS = ['ada', 'grace', 'linus', 'margaret']
const SNAPSHOT = 'imposter:snapshot:v1'

async function table(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 })
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, IDS)
  const roles = await startWithWords(room, conns)
  /** The new object gets a copy of storage, so the old one's timers cannot touch it. */
  const restart = async (downMs = 1_000) => {
    const saved = new Map(storage)
    t.mock.timers.tick(downMs)
    return restartRoom(saved)
  }
  return { room, conns, storage, restart, ...roles, tick: (ms: number) => t.mock.timers.tick(ms) }
}

async function finishVote(room: Room, conns: Map<string, FakeConnection>, imposterId: string) {
  const crew = IDS.find((id) => id !== imposterId)!
  for (const [id, conn] of conns) {
    await send(room, conn, { type: 'CAST_VOTE', targetId: id === imposterId ? crew : imposterId })
  }
}

test('restart during clue writing keeps roles, words, clues and the round playable', async (t) => {
  const { room, conns, imposterId, crewIds, restart } = await table(t)
  await send(room, conns.get(crewIds[0]!)!, { type: 'SUBMIT_CLUE', text: 'orchard' })
  const hostId = room.state.hostId
  const next = await restart()
  assert.equal(next.state.phase, 'clue_write')
  assert.equal(next.state.hostId, hostId)
  const back = await joinAll(next, IDS)
  assert.equal(back.get(imposterId)!.lastState().imposterWord, 'orange')
  assert.equal(back.get(crewIds[1]!)!.lastState().word, 'apple')
  assert.equal(back.get(crewIds[0]!)!.lastState().myClue, 'orchard')
  assert.ok(IDS.every((id) => next.state.players[id].isSpectator === false))
  await submitAllClues(next, back)
  await send(next, back.get(hostId)!, { type: 'CALL_VOTE' })
  await finishVote(next, back, imposterId)
  assert.equal(next.state.phase, 'reveal')
  assert.equal(next.state.winner, 'crew')
  assert.equal(next.state.stats.roundsCompleted, 1)
})

test('restart during clue reveal and voting resumes the phase and earlier ballots', async (t) => {
  const { room, conns, imposterId, crewIds, restart } = await table(t)
  await submitAllClues(room, conns, (id) => `clue${IDS.indexOf(id)}`.replace(/\d/, (d) => 'abcd'[+d]!))
  const revealed = await restart()
  assert.equal(revealed.state.phase, 'clue_reveal')
  assert.equal(Object.keys(revealed.state.revealedClues).length, 4)

  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  await send(room, conns.get(crewIds[0]!)!, { type: 'CAST_VOTE', targetId: imposterId })
  const next = await restart()
  assert.equal(next.state.phase, 'voting')
  const back = await joinAll(next, IDS)
  assert.deepEqual(back.get(crewIds[0]!)!.lastState().votes, { [crewIds[0]!]: imposterId })
  assert.deepEqual(back.get(crewIds[1]!)!.lastState().votes, {})
  await finishVote(next, back, imposterId)
  assert.equal(next.state.winner, 'crew')
})

test('a deadline that passed while the room was down leaves time to reconnect', async (t) => {
  const { room, restart, tick } = await table(t)
  const next = await restart(room.state.gameSettings.writeSeconds * 1000 + 5_000)
  assert.equal(next.state.phase, 'clue_write')
  tick(19_000)
  assert.equal(next.state.phase, 'clue_write')
  tick(1_000)
  assert.equal(next.state.phase, 'clue_reveal')
})

test('players who do not come back after a restart are removed after the grace', async (t) => {
  const { restart, tick, imposterId } = await table(t)
  const next = await restart()
  for (const id of IDS.filter((x) => x !== imposterId)) await join(next, id)
  tick(45_000)
  assert.equal(next.state.players[imposterId], undefined)
  assert.equal(next.state.revealReason, 'imposter_left')
})

test('seats stay protected across a restart', async (t) => {
  const { restart, imposterId } = await table(t)
  const next = await restart()
  const attacker = await join(next, imposterId, 'Mallory', 'attacker-key-0123456789')
  assert.ok(attacker.sent.some((raw) => raw.includes('SEAT_TAKEN')))
  assert.equal(attacker.lastState().imposterWord, '')
})

test('lobby settings, pack and custom pair survive a restart', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, IDS)
  const host = conns.get('ada')!
  await send(room, host, { type: 'SET_GAME_SETTINGS', maxClueRounds: 2 })
  await send(room, host, { type: 'SET_NEXT_WORDS', word: 'apple', imposterWord: 'orange' })
  const next = await restartRoom(new Map(storage))
  const back = await joinAll(next, IDS)
  assert.equal(next.state.gameSettings.maxClueRounds, 2)
  await send(next, back.get('ada')!, { type: 'START_GAME' })
  assert.equal(next.state.word, 'apple')
})

test('an old snapshot is dropped but the room record is kept', async (t) => {
  const { room, storage, restart } = await table(t)
  storage.set('imposter:stats:v1', JSON.stringify({ roundsCompleted: 4, crewWins: 3, imposterWins: 1 }))
  const next = await restart(room.state.gameSettings.writeSeconds * 1000 + 6 * 60_000)
  assert.equal(next.state.phase, 'lobby')
  assert.deepEqual(next.state.players, {})
  assert.equal(next.state.stats.crewWins, 3)
})

test('a damaged snapshot opens a clean lobby', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  for (const bad of ['{', 'null', '{}', '{"savedAt":0,"state":{"players":{"a":null}}}', '[]']) {
    const room = await restartRoom(new Map([[SNAPSHOT, bad]]))
    const conn = await join(room, 'ada')
    assert.equal(room.state.phase, 'lobby', bad)
    assert.equal(conn.lastState().hostId, 'ada')
  }
})

test('unchanged broadcasts do not write to storage', async (t) => {
  const { room, storage, tick } = await table(t)
  const before = storage.get(SNAPSHOT)
  tick(5_000)
  room.broadcast()
  assert.equal(storage.get(SNAPSHOT), before)
})
