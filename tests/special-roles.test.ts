import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { dealSpecialRoles, type Role } from '../server/src/game-rules.ts'
import { joinAll, makeRoom, send, startWithWords, submitAllClues } from './helpers/room-harness.ts'

const IDS = ['ada', 'bob', 'cat', 'dan', 'eve', 'fay']
const ALL = { roleDetective: true, roleJester: true, roleDecoy: true }
const SECRET = 'a-test-secret-that-is-long-enough-0123'

async function table(t: TestContext, settings: Record<string, boolean>, ids = IDS) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom({ ROUND_RESULT_SECRET: SECRET })
  const conns = await joinAll(room, ids)
  const host = conns.get('ada')!
  await send(room, host, { type: 'SET_GAME_SETTINGS', ...settings })
  const { imposterId } = await startWithWords(room, conns)
  const who = (role: Role) => ids.find((id) => room.state.players[id].role === role)
  const accuse = async (target: string) => {
    await submitAllClues(room, conns)
    await send(room, host, { type: 'CALL_VOTE' })
    for (const [id, conn] of conns) {
      const other = ids.find((x) => x !== target)!
      await send(room, conn, { type: 'CAST_VOTE', targetId: id === target ? other : target })
    }
  }
  return { room, conns, host, imposterId, who, accuse }
}

test('roles are off by default and each one has its own switch', async (t) => {
  for (const [key, role] of [
    ['roleDetective', 'detective'],
    ['roleJester', 'jester'],
    ['roleDecoy', 'decoy'],
  ] as const) {
    await t.test(role, async (t) => {
      const { room } = await table(t, { [key]: true })
      const dealt = IDS.map((id) => room.state.players[id].role).filter(Boolean)
      assert.deepEqual(dealt, [role])
    })
  }
  await t.test('none', async (t) => {
    const { room } = await table(t, {})
    assert.ok(IDS.every((id) => room.state.players[id].role === null))
  })
})

test('two ordinary crew always remain and imposters never get a role', async (t) => {
  const roles: Role[] = ['detective', 'jester', 'decoy']
  assert.deepEqual([1, 2, 3, 4, 5, 9].map((n) => dealSpecialRoles(IDS.concat('g', 'h', 'i').slice(0, n), roles).size), [0, 0, 1, 2, 3, 3])
  const { room, imposterId } = await table(t, ALL)
  for (let i = 0; i < 200; i++) {
    room.startGame()
    const players = IDS.map((id) => room.state.players[id])
    assert.ok(players.every((p) => !(p.isImposter && p.role)))
    const tip = room.state.players[room.state.innocentId]
    assert.ok(!tip.isImposter && tip.role !== 'decoy' && tip.role !== 'detective')
  }
  assert.ok(imposterId)
})

test('only the owner sees a role, and only the detective gets the tip', async (t) => {
  const { room, conns, who, imposterId, accuse } = await table(t, ALL)
  const detective = who('detective')!
  await accuse(imposterId)
  for (const [id, conn] of conns) {
    for (const v of conn.states().filter((s) => !['lobby', 'reveal'].includes(s.phase))) {
      for (const other of IDS) {
        assert.equal(v.players[other].role, other === id ? room.state.players[id].role : null)
      }
      assert.equal(v.innocentId, id === detective ? room.state.innocentId : null)
    }
    assert.equal(conn.lastState().players[detective].role, 'detective')
  }
})

test('voting out the jester: jester wins, the record does not move', async (t) => {
  const { room, who, accuse } = await table(t, ALL)
  const jester = who('jester')!
  await accuse(jester)
  assert.equal(room.state.phase, 'reveal')
  assert.equal(room.state.revealReason, 'jester_won')
  assert.equal(room.state.accusedId, jester)
  assert.equal(room.state.winner, null)
  assert.equal(room.state.stats.roundsCompleted, 0)
})

test('voting out the decoy or the detective is a wrong accusation', async (t) => {
  for (const role of ['decoy', 'detective'] as const) {
    await t.test(role, async (t) => {
      const { room, who, accuse } = await table(t, ALL)
      await accuse(who(role)!)
      assert.equal(room.state.winner, 'imposter')
      assert.equal(room.state.revealReason, 'wrong_accusation')
    })
  }
})

test('the decoy is recorded on the imposter side', async (t) => {
  const { room, who, imposterId, accuse } = await table(t, { roleDecoy: true })
  const decoy = who('decoy')!
  await accuse(imposterId)
  // Signing runs off the main thread, so wait by the clock: a busy machine needs more turns.
  const giveUp = performance.now() + 10_000
  while (room.receipts.size === 0 && performance.now() < giveUp) {
    await new Promise((r) => setImmediate(r))
  }
  assert.equal(room.receipts.size, IDS.length)
  for (const id of IDS) {
    const result = JSON.parse(room.receipts.get(id).payload)
    assert.equal(result.was_imposter, id === imposterId || id === decoy)
  }
})

test('End game clears every role', async (t) => {
  const { room, host } = await table(t, ALL)
  await send(room, host, { type: 'END_GAME' })
  assert.ok(IDS.every((id) => room.state.players[id].role === null))
  assert.equal(room.state.innocentId, null)
})
