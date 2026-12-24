import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { isCorrectGuess } from '../server/src/game-rules.ts'
import {
  disconnect,
  joinAll,
  makeRoom,
  restartRoom,
  send,
  startWithWords,
  submitAllClues,
} from './helpers/room-harness.ts'

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

async function caught(t: TestContext, ids = ['ada', 'bob', 'cat', 'dan'], twoImposters = false) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, ids)
  await send(room, conns.get(ids[0]!)!, { type: 'SET_GAME_SETTINGS', twoImposters })
  const { imposterId, crewIds } = await startWithWords(room, conns, 'Crème Brûlée', 'orange', true)
  await submitAllClues(room, conns)
  await send(room, conns.get(ids[0]!)!, { type: 'CALL_VOTE' })
  for (const [id, conn] of conns) {
    await send(room, conn, { type: 'CAST_VOTE', targetId: id === imposterId ? crewIds[0] : imposterId })
  }
  assert.equal(room.state.phase, 'final_guess')
  const guess = (id: string, text: string) => send(room, conns.get(id)!, { type: 'SUBMIT_GUESS', text })
  return { room, storage, conns, imposterId, crewIds, guess }
}

test('guesses forgive case, accents, spacing and articles, not spelling', () => {
  assert.ok(isCorrectGuess('  creme brulee ', 'Crème Brûlée'))
  assert.ok(isCorrectGuess('The Eiffel-Tower', 'eiffel tower'))
  assert.ok(isCorrectGuess('東京', '東京'))
  assert.ok(!isCorrectGuess('crem brulee', 'Crème Brûlée'))
  assert.ok(!isCorrectGuess('', 'apple'))
  assert.ok(!isCorrectGuess('!!!', '???'))
})

test('a right guess steals the win and is counted separately', async (t) => {
  const { room, conns, imposterId, crewIds, guess } = await caught(t)
  await guess(imposterId, 'creme brulee')
  assert.equal(room.state.winner, 'imposter')
  assert.equal(room.state.revealReason, 'imposter_stole')
  assert.deepEqual(room.state.stats, { roundsCompleted: 1, crewWins: 0, imposterWins: 1, steals: 1 })
  const seen = conns.get(crewIds[0]!)!.lastState()
  assert.deepEqual(seen.finalGuess, { name: imposterId, text: 'creme brulee' })
})

test('a wrong guess keeps the crew win and there is no second try', async (t) => {
  const { room, imposterId, guess } = await caught(t)
  await guess(imposterId, 'apple')
  await guess(imposterId, 'creme brulee')
  assert.equal(room.state.winner, 'crew')
  assert.equal(room.state.revealReason, 'caught_imposter')
  assert.deepEqual(room.state.stats, { roundsCompleted: 1, crewWins: 1, imposterWins: 0, steals: 0 })
})

test('running out of time keeps the crew win', async (t) => {
  const { room } = await caught(t)
  t.mock.timers.tick(19_999)
  assert.equal(room.state.phase, 'final_guess')
  t.mock.timers.tick(1)
  assert.equal(room.state.winner, 'crew')
  assert.equal(room.state.finalGuess.text, null)
})

test('only the caught imposter can guess, and a blank does not use it up', async (t) => {
  const { room, imposterId, crewIds, guess } = await caught(t)
  await guess(crewIds[0]!, 'creme brulee')
  await guess(imposterId, '   ')
  assert.equal(room.state.phase, 'final_guess')
})

test('the guesser is never sent the crew word, ballots or the other imposter', async (t) => {
  const ids = ['ada', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus']
  const { conns, imposterId } = await caught(t, ids, true)
  for (const [id, conn] of conns) {
    const v = conn.states().find((s) => s.phase === 'final_guess')!
    if (id === imposterId) assert.ok(!JSON.stringify(v).includes('Crème'))
    assert.deepEqual(Object.keys(v.votes), [id])
    for (const p of Object.values(v.players as Record<string, { id: string; isImposter: boolean }>)) {
      if (p.id !== id) assert.equal(p.isImposter, false)
    }
  }
})

test('leaving mid-guess does not undo being caught', async (t) => {
  const { room, conns, imposterId } = await caught(t)
  disconnect(room, conns.get(imposterId)!)
  t.mock.timers.tick(45_000)
  assert.equal(room.state.winner, 'crew')
  assert.equal(room.state.stats.crewWins, 1)
})

test('a crew member leaving does not end the guess early', async (t) => {
  const { room, conns, crewIds } = await caught(t, ['ada', 'bob', 'cat'])
  room.connToUser.delete(conns.get(crewIds[1]!)!.id)
  room.finalizePlayerDisconnect(crewIds[1])
  assert.equal(room.state.phase, 'final_guess')
})

test('End game during the guess stops its timer', async (t) => {
  const { room, conns } = await caught(t)
  await send(room, conns.get(room.state.hostId)!, { type: 'END_GAME' })
  t.mock.timers.tick(60_000)
  assert.equal(room.state.phase, 'lobby')
  assert.equal(room.state.stats.roundsCompleted, 0)
})

test('a restart mid-guess gives the time back', async (t) => {
  const { storage } = await caught(t)
  await flush()
  const next = await restartRoom(storage)
  assert.equal(next.state.phase, 'final_guess')
  t.mock.timers.tick(20_000)
  assert.equal(next.state.winner, 'crew')
})
