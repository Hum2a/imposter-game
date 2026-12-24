import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { pickTwist, TWIST_MIN_GAP } from '../server/src/game-rules.ts'
import {
  disconnect,
  joinAll,
  makeRoom,
  restartRoom,
  send,
  startWithWords,
  submitAllClues,
} from './helpers/room-harness.ts'

const IDS = ['ada', 'bob', 'cat', 'dan']
const ready = { enabled: true, players: 4, normalRounds: TWIST_MIN_GAP, roundsCompleted: 1 }

/** A table dealt the given twist by a real roll. */
async function twisted(t: TestContext, roll: number, finalGuess = true) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const storage = new Map<string, string>()
  const room = makeRoom({ ROUND_RESULT_SECRET: 'x'.repeat(40) }, storage)
  const conns = await joinAll(room, IDS)
  const host = conns.get('ada')!
  await send(room, host, { type: 'SET_GAME_SETTINGS', chaosRounds: true })
  room.normalRounds = TWIST_MIN_GAP
  room.state.stats = { roundsCompleted: 1, crewWins: 1, imposterWins: 0, steals: 0 }
  const random = t.mock.method(Math, 'random', () => roll)
  // startWithWords needs one imposter to report, so start by hand.
  await send(room, host, { type: 'SET_GAME_SETTINGS', finalGuess })
  await send(room, host, { type: 'SET_NEXT_WORDS', word: 'apple', imposterWord: 'orange' })
  await send(room, host, { type: 'START_GAME' })
  random.mock.restore()
  const vote = async (messageFor: (id: string) => Record<string, unknown>) => {
    await submitAllClues(room, conns)
    await send(room, host, { type: 'CALL_VOTE' })
    for (const [id, conn] of conns) await send(room, conn, { type: 'CAST_VOTE', ...messageFor(id) })
  }
  const accuse = (target: string) => vote((id) => ({ targetId: id === target ? 'ada' : target }))
  return { room, conns, storage, vote, accuse }
}

test('twists are opt-in, rare, spaced out and never in a first game', () => {
  const always = () => 0
  assert.equal(makeRoom().state.gameSettings.chaosRounds, false)
  assert.ok(pickTwist(ready, always))
  assert.equal(pickTwist({ ...ready, enabled: false }, always), null)
  assert.equal(pickTwist({ ...ready, players: 2 }, always), null)
  assert.equal(pickTwist({ ...ready, normalRounds: TWIST_MIN_GAP - 1 }, always), null)
  assert.equal(pickTwist({ ...ready, roundsCompleted: 0 }, always), null)
  let twists = 0
  for (let i = 0; i < 1000; i++) if (pickTwist(ready, () => i / 1000)) twists++
  assert.equal(twists, 250)
})

test('over many rounds there are always three normal ones between twists', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const conns = await joinAll(room, IDS)
  await send(room, conns.get('ada')!, { type: 'SET_GAME_SETTINGS', chaosRounds: true })
  room.state.stats.roundsCompleted = 1
  let gap = 0
  let twists = 0
  for (let i = 0; i < 400; i++) {
    room.startGame()
    if (room.state.twist) {
      assert.ok(gap >= TWIST_MIN_GAP, `twist after ${gap}`)
      gap = 0
      twists++
    } else gap++
  }
  assert.ok(twists > 20, `only ${twists}`)
})

for (const [twist, roll] of [['no_imposter', 0], ['all_imposters', 0.2]] as const) {
  test(`${twist}: secret in play, explained at reveal, no effect on the record`, async (t) => {
    const { room, conns, accuse } = await twisted(t, roll)
    assert.equal(room.state.twist, twist)
    const all = twist === 'all_imposters'
    await accuse('bob')
    assert.equal(room.state.phase, 'reveal', 'no final guess')
    for (const [id, conn] of conns) {
      for (const v of conn.states().filter((s) => !['lobby', 'reveal'].includes(s.phase))) {
        assert.equal(v.twist, null)
        assert.equal(v.imposterCount, 1)
        assert.equal(v.word, all ? '' : 'apple')
        assert.equal(v.imposterWord, all ? 'orange' : '')
        assert.equal(v.players[id].isImposter, all)
        for (const other of IDS) if (other !== id) assert.equal(v.players[other].isImposter, false)
      }
      const reveal = conn.lastState()
      assert.equal(reveal.twist, twist)
      assert.equal(reveal.revealReason, 'twist')
      assert.equal(reveal.accusedId, 'bob')
      assert.equal(reveal.winner, null)
    }
    assert.deepEqual(room.state.stats, { roundsCompleted: 1, crewWins: 1, imposterWins: 0, steals: 0 })
    assert.equal(room.receipts.size, 0)
  })
}

test('no imposter: a majority skip ends the round', async (t) => {
  const { room, vote } = await twisted(t, 0)
  await vote(() => ({ skip: true }))
  assert.equal(room.state.revealReason, 'twist')
  assert.equal(room.state.accusedId, null)
})

test('all imposters: a majority skip goes back to clues', async (t) => {
  const { room, vote } = await twisted(t, 0.2)
  await vote(() => ({ skip: true }))
  assert.equal(room.state.phase, 'clue_write')
  assert.equal(room.state.twist, 'all_imposters')
})

test('someone leaving a no-imposter round does not give it away', async (t) => {
  const { room, conns } = await twisted(t, 0)
  disconnect(room, conns.get('dan')!)
  t.mock.timers.tick(45_000)
  assert.notEqual(room.state.revealReason, 'imposter_left')
  assert.equal(room.state.twist, 'no_imposter')
})

test('the next round is normal again, and a restart keeps the twist and the gap', async (t) => {
  const { room, conns, storage } = await twisted(t, 0)
  await new Promise<void>((resolve) => setImmediate(resolve))
  const next = await restartRoom(storage)
  assert.equal(next.state.twist, 'no_imposter')
  assert.equal(next.normalRounds, 0)
  await send(room, conns.get('ada')!, { type: 'END_GAME' })
  assert.equal(room.state.twist, null)
  const { imposterId } = await startWithWords(room, conns)
  assert.ok(imposterId)
})
