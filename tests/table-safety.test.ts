import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  disconnect,
  join,
  joinAll,
  makeRoom,
  send,
  startWithWords,
  submitAllClues,
  type FakeConnection,
  type Room,
} from './helpers/room-harness.ts'

const GRACE_MS = 45_000
const FOUR = ['ada', 'grace', 'linus', 'margaret']

async function table(t: TestContext, ids = FOUR) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const conns = await joinAll(room, ids)
  // Long timers so the 45s grace ends inside the phase under test.
  await send(room, conns.get(ids[0]!)!, {
    type: 'SET_GAME_SETTINGS',
    writeSeconds: 120,
    voteSeconds: 180,
  })
  const { imposterId, crewIds } = await startWithWords(room, conns)
  return { room, conns, imposterId, crewIds, tick: (ms: number) => t.mock.timers.tick(ms) }
}

async function toPhase(room: Room, conns: Map<string, FakeConnection>, phase: string) {
  if (phase === 'clue_write') return
  await submitAllClues(room, conns)
  if (phase === 'voting') await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, phase)
}

const sawError = (conn: FakeConnection, code: string) =>
  conn.sent.some((raw) => raw.includes(`"${code}"`))

// PRJ-2042
for (const [label, key] of [
  ['a different key', 'attacker-key-0123456789'],
  ['no key', ''],
] as const) {
  test(`seat hijack: ${label} cannot take the imposter's or the host's seat`, async (t) => {
    const { room, imposterId } = await table(t)
    const hostId = room.state.hostId as string
    for (const target of [imposterId, hostId]) {
      const attacker = await join(room, target, 'Mallory', key)
      assert.ok(sawError(attacker, 'SEAT_TAKEN'))
      assert.equal(room.state.players[target].name, target, 'name untouched')
      const seen = attacker.lastState()
      assert.equal(seen.viewerId, null)
      assert.equal(seen.word, '')
      assert.equal(seen.imposterWord, '')
      assert.ok(Object.values(seen.players).every((p) => !(p as { isImposter: boolean }).isImposter))
      await send(room, attacker, { type: 'END_GAME' })
      assert.equal(room.state.phase, 'clue_write', 'refused socket has no host powers')
    }
  })
}

test('seat hijack: the seat stays protected during the disconnect grace', async (t) => {
  const { room, conns, imposterId } = await table(t)
  disconnect(room, conns.get(imposterId)!)
  const attacker = await join(room, imposterId, 'Mallory', 'attacker-key-0123456789')
  assert.ok(sawError(attacker, 'SEAT_TAKEN'))
  const owner = await join(room, imposterId)
  assert.equal(owner.lastState().viewerId, imposterId)
  assert.equal(owner.lastState().imposterWord, 'orange')
})

test('seat keys are never sent to any client', async (t) => {
  const { room, conns } = await table(t)
  await submitAllClues(room, conns)
  for (const conn of conns.values()) {
    for (const raw of conn.sent) assert.ok(!raw.includes('seat-key-for-') && !raw.includes('seatKey'))
  }
})

test('one connection cannot occupy a second seat', async (t) => {
  const { room, conns } = await table(t)
  await send(room, conns.get('ada')!, { type: 'JOIN', userId: 'extra', name: 'Extra' })
  assert.ok(sawError(conns.get('ada')!, 'ALREADY_JOINED'))
  assert.equal(room.state.players.extra, undefined)
})

// PRJ-2043
test('end game keeps players, host, settings and stats', async (t) => {
  const { room, conns } = await table(t)
  room.state.stats.crewWins = 3
  const hostId = room.state.hostId as string
  await send(room, conns.get(hostId)!, { type: 'END_GAME' })
  assert.equal(room.state.phase, 'lobby')
  assert.deepEqual(Object.keys(room.state.players).sort(), FOUR)
  assert.equal(room.state.hostId, hostId)
  assert.equal(room.state.gameSettings.writeSeconds, 120)
  assert.equal(room.state.stats.crewWins, 3)
  assert.equal(room.state.round, 1)
  await send(room, conns.get(hostId)!, { type: 'START_GAME' })
  assert.equal(room.state.phase, 'clue_write', 'the same table can play again')
})

test('end game still removes a player whose grace was already running', async (t) => {
  const { room, conns, tick } = await table(t)
  const gone = FOUR.find((id) => id !== room.state.hostId)!
  disconnect(room, conns.get(gone)!)
  await send(room, conns.get(room.state.hostId)!, { type: 'END_GAME' })
  tick(GRACE_MS)
  assert.equal(room.state.players[gone], undefined)
})

// PRJ-2044
for (const phase of ['clue_write', 'clue_reveal', 'voting']) {
  test(`everyone leaving during ${phase} resets the room`, async (t) => {
    const { room, conns, tick } = await table(t)
    await toPhase(room, conns, phase)
    for (const conn of conns.values()) disconnect(room, conn)
    tick(GRACE_MS)
    assert.equal(room.state.phase, 'lobby')
    assert.equal(room.state.clueEndsAt, null)
    assert.equal(room.state.voteEndsAt, null)
    tick(400_000)
    assert.equal(room.state.phase, 'lobby', 'no timer revives the dead round')
    const next = await join(room, 'newcomer')
    assert.equal(room.state.hostId, 'newcomer')
    assert.equal(next.lastState().players.newcomer.isSpectator, false)
  })
}

test('a room left with only spectators returns to a playable lobby', async (t) => {
  const { room, conns, tick } = await table(t)
  await join(room, 'watcher')
  for (const conn of conns.values()) disconnect(room, conn)
  tick(GRACE_MS)
  assert.equal(room.state.phase, 'lobby')
  assert.equal(room.state.hostId, 'watcher')
  assert.equal(room.state.players.watcher.isSpectator, false)
})

// PRJ-2045
for (const phase of ['clue_write', 'clue_reveal', 'voting']) {
  test(`imposter leaving during ${phase} voids the round`, async (t) => {
    const { room, conns, imposterId, crewIds, tick } = await table(t)
    await toPhase(room, conns, phase)
    disconnect(room, conns.get(imposterId)!)
    tick(GRACE_MS - 1)
    assert.equal(room.state.phase, phase, 'they may still come back')
    tick(1)
    const seen = conns.get(crewIds[0]!)!.lastState()
    assert.equal(seen.phase, 'reveal')
    assert.equal(seen.revealReason, 'imposter_left')
    assert.equal(seen.departedName, imposterId)
    assert.equal(seen.winner, null)
    assert.deepEqual(room.state.stats, { roundsCompleted: 0, crewWins: 0, imposterWins: 0, steals: 0 })
    tick(400_000)
    assert.equal(room.state.phase, 'reveal', 'old timers are stopped')
    await send(room, conns.get(room.state.hostId)!, { type: 'NEXT_ROUND' })
    assert.equal(room.state.phase, 'clue_write')
    assert.equal(room.state.departedName, null)
  })
}

test('dropping below three players voids the round; four to three does not', async (t) => {
  const { room, conns, crewIds, tick } = await table(t)
  disconnect(room, conns.get(crewIds[0]!)!)
  tick(GRACE_MS)
  assert.equal(room.state.phase, 'clue_write')
  disconnect(room, conns.get(crewIds[1]!)!)
  tick(GRACE_MS)
  assert.equal(room.state.phase, 'reveal')
  assert.equal(room.state.revealReason, 'too_few_players')
  assert.equal(room.state.winner, null)
})

// PRJ-2046
test('ballots stay secret until reveal, for players and spectators', async (t) => {
  const { room, conns, imposterId, crewIds } = await table(t)
  const spectator = await join(room, 'watcher')
  await toPhase(room, conns, 'voting')
  const voter = crewIds[0]!
  await send(room, conns.get(voter)!, { type: 'CAST_VOTE', targetId: imposterId })
  for (const [id, conn] of [...conns, ['watcher', spectator] as const]) {
    const seen = conn.lastState()
    assert.equal(seen.players[voter].hasVoted, true, 'who has voted is public')
    assert.deepEqual(seen.votes, id === voter ? { [voter]: imposterId } : {})
    assert.equal(seen.players[voter].votedFor, id === voter ? imposterId : null)
  }
  for (const id of [...crewIds.slice(1), imposterId]) {
    await send(room, conns.get(id)!, {
      type: 'CAST_VOTE',
      targetId: id === imposterId ? voter : imposterId,
    })
  }
  const reveal = spectator.lastState()
  assert.equal(reveal.phase, 'reveal')
  assert.equal(Object.keys(reveal.votes).length, 4)
})

// PRJ-2047
test('calling a vote needs your own clue and keeps the submitted clues', async (t) => {
  const { room, conns } = await table(t)
  await send(room, conns.get('ada')!, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'clue_write')
  assert.ok(sawError(conns.get('ada')!, 'CALL_VOTE_NEEDS_CLUE'))
  await send(room, conns.get('ada')!, { type: 'SUBMIT_CLUE', text: 'orchard' })
  await send(room, conns.get('ada')!, { type: 'CALL_VOTE' })
  const seen = conns.get('grace')!.lastState()
  assert.equal(seen.phase, 'voting')
  assert.deepEqual(seen.revealedClues, { ada: 'orchard', grace: '', linus: '', margaret: '' })
})

test('each player can call two votes per round, and the limit resets', async (t) => {
  const { room, conns, tick } = await table(t)
  const ada = conns.get('ada')!
  for (let i = 0; i < 2; i++) {
    await send(room, ada, { type: 'SUBMIT_CLUE', text: 'orchard' })
    await send(room, ada, { type: 'CALL_VOTE' })
    assert.equal(room.state.phase, 'voting')
    tick(180_000) // everyone skips, back to clues
    assert.equal(room.state.phase, 'clue_write')
  }
  await send(room, ada, { type: 'SUBMIT_CLUE', text: 'orchard' })
  await send(room, ada, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'clue_write')
  assert.ok(sawError(ada, 'CALL_VOTE_LIMIT'))
  const grace = conns.get('grace')!
  await send(room, grace, { type: 'SUBMIT_CLUE', text: 'pip' })
  await send(room, grace, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'voting', 'the limit is per player')
  await send(room, conns.get(room.state.hostId)!, { type: 'BACK_TO_LOBBY' })
  await send(room, conns.get(room.state.hostId)!, { type: 'START_GAME' })
  await send(room, ada, { type: 'SUBMIT_CLUE', text: 'orchard' })
  await send(room, ada, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'voting')
})
