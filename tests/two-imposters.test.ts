import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { imposterCountFor, pickImposters } from '../server/src/game-rules.ts'
import {
  disconnect,
  join,
  joinAll,
  makeRoom,
  send,
  startWithWords,
  submitAllClues,
} from './helpers/room-harness.ts'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `player${String.fromCharCode(97 + i)}`)

async function table(t: TestContext, n: number, twoImposters = true) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const conns = await joinAll(room, ids(n))
  const host = conns.get('playera')!
  await send(room, host, { type: 'SET_GAME_SETTINGS', twoImposters, writeSeconds: 120, voteSeconds: 180 })
  await startWithWords(room, conns)
  const imposters = ids(n).filter((id) => room.state.players[id].isImposter)
  const crew = ids(n).filter((id) => !imposters.includes(id))
  const vote = async (targetOf: (id: string) => string) => {
    await submitAllClues(room, conns)
    await send(room, host, { type: 'CALL_VOTE' })
    for (const [id, conn] of conns) await send(room, conn, { type: 'CAST_VOTE', targetId: targetOf(id) })
  }
  return { room, conns, imposters, crew, vote, tick: (ms: number) => t.mock.timers.tick(ms) }
}

test('the setting is off by default and gated by table size', () => {
  assert.equal(makeRoom().state.gameSettings.twoImposters, false)
  assert.deepEqual([6, 7, 10].map((n) => imposterCountFor(n, true)), [1, 2, 2])
  assert.equal(imposterCountFor(10, false), 1)
})

test('imposters are different players and every pair is possible', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 2000; i++) {
    const pair = [...pickImposters(['a', 'b', 'c', 'd'], 2)].sort()
    assert.equal(pair.length, 2)
    seen.add(pair.join(''))
  }
  assert.equal(seen.size, 6)
})

for (const n of [7, 10]) {
  test(`${n} players: two imposters share the decoy and are never told about each other`, async (t) => {
    const { room, conns, imposters, crew, vote } = await table(t, n)
    assert.equal(imposters.length, 2)
    await vote((id) => (id === imposters[0] ? imposters[1]! : imposters[0]!))
    assert.equal(room.state.phase, 'reveal')
    for (const [id, conn] of conns) {
      const isImposter = imposters.includes(id)
      for (const v of conn.states().filter((s) => !['lobby', 'reveal'].includes(s.phase))) {
        assert.equal(v.word, isImposter ? '' : 'apple')
        assert.equal(v.imposterWord, isImposter ? 'orange' : '')
        assert.equal(v.imposterCount, 2)
        const flagged = Object.values(v.players as Record<string, { id: string; isImposter: boolean }>)
          .filter((p) => p.isImposter)
          .map((p) => p.id)
        assert.deepEqual(flagged, isImposter ? [id] : [])
      }
    }
    const reveal = conns.get(crew[0]!)!.lastState()
    assert.deepEqual(imposters.map((id) => reveal.players[id].isImposter), [true, true])
  })
}

test('catching either imposter wins it for the crew; a wrong accusation does not', async (t) => {
  await t.test('second imposter caught', async (t) => {
    const { room, imposters, vote } = await table(t, 7)
    await vote((id) => (id === imposters[1] ? imposters[0]! : imposters[1]!))
    assert.equal(room.state.winner, 'crew')
  })
  await t.test('crew member accused', async (t) => {
    const { room, crew, vote } = await table(t, 7)
    await vote((id) => (id === crew[0] ? crew[1]! : crew[0]!))
    assert.equal(room.state.winner, 'imposter')
  })
})

test('a majority skip goes back to clues with the same two imposters', async (t) => {
  const { room, conns, imposters } = await table(t, 7)
  await submitAllClues(room, conns)
  await send(room, conns.get('playera')!, { type: 'CALL_VOTE' })
  for (const conn of conns.values()) await send(room, conn, { type: 'CAST_VOTE', skip: true })
  assert.equal(room.state.phase, 'clue_write')
  assert.deepEqual(ids(7).filter((id) => room.state.players[id].isImposter), imposters)
})

test('the round goes on when one imposter leaves and is void when both do', async (t) => {
  const { room, conns, imposters, tick } = await table(t, 8)
  disconnect(room, conns.get(imposters[0]!)!)
  tick(45_000)
  assert.equal(room.state.phase, 'clue_write')
  disconnect(room, conns.get(imposters[1]!)!)
  tick(45_000)
  assert.equal(room.state.revealReason, 'imposter_left')
})

test('six players get one imposter even with the setting on; a new pair re-deals two', async (t) => {
  await t.test('six', async (t) => {
    const { room, imposters } = await table(t, 6)
    assert.equal(imposters.length, 1)
    assert.equal(room.state.imposterCount, 1)
  })
  await t.test('new pair each cycle', async (t) => {
    const { room, conns, tick } = await table(t, 7)
    room.state.gameSettings.newWordPairEachClueCycle = true
    await submitAllClues(room, conns)
    await send(room, conns.get('playera')!, { type: 'CONTINUE_CLUE_REVEAL' })
    assert.equal(ids(7).filter((id) => room.state.players[id].isImposter).length, 2)
    tick(0)
  })
})

test('only the host can switch it on', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  await join(room, 'host')
  const guest = await join(room, 'guest')
  await send(room, guest, { type: 'SET_GAME_SETTINGS', twoImposters: true })
  assert.equal(room.state.gameSettings.twoImposters, false)
})
