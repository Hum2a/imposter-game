import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as server from '../server/src/game-rules.ts'
import { clueWarning, draftSlot } from '../src/lib/clue-draft.ts'
import { RULE_NUMBERS, ruleLines } from '../src/lib/rules.ts'
import { PRESETS } from '../src/data/presets.ts'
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

async function toVoting(room: Room, conns: Map<string, FakeConnection>) {
  await submitAllClues(room, conns)
  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'voting')
}

test('a spectator picks a suspect in private, and it is checked at reveal', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  const { imposterId, crewIds } = await startWithWords(room, conns)
  const right = await join(room, 'right')
  const wrong = await join(room, 'wrong')
  assert.equal(room.state.players.right.isSpectator, true)

  await send(room, right, { type: 'PREDICT', targetId: crewIds[0] })
  await send(room, right, { type: 'PREDICT', targetId: imposterId })
  await send(room, wrong, { type: 'PREDICT', targetId: crewIds[0] })
  assert.equal(right.lastState().myPrediction, imposterId)

  await toVoting(room, conns)
  for (const id of ['a', 'b', 'c']) {
    const target = id === imposterId ? crewIds[0] : imposterId
    await send(room, conns.get(id)!, { type: 'CAST_VOTE', targetId: target })
  }
  assert.equal(room.state.phase, 'reveal')

  for (const conn of [...conns.values(), wrong]) {
    for (const s of conn.states().filter((s) => s.phase !== 'reveal')) {
      assert.equal(s.predictions, undefined, 'nobody sees picks before reveal')
      if (conn !== wrong) assert.equal(s.myPrediction, undefined)
      assert.deepEqual(s.seers, {})
    }
  }
  const seen = conns.get('a')!.lastState()
  assert.deepEqual(seen.predictions, { right: imposterId, wrong: crewIds[0] })
  assert.deepEqual(seen.seers, {
    right: { name: 'right', right: 1, total: 1 },
    wrong: { name: 'wrong', right: 0, total: 1 },
  })
})

test('players cannot predict, and nobody can pick a spectator or a made-up player', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  await startWithWords(room, conns)
  const watcher = await join(room, 'watcher')
  await join(room, 'other')
  await send(room, conns.get('a')!, { type: 'PREDICT', targetId: 'b' })
  for (const targetId of ['other', 'watcher', 'nobody', '__proto__', 7]) {
    await send(room, watcher, { type: 'PREDICT', targetId })
  }
  assert.deepEqual(room.predictions, {})
})

test('a prediction survives a server restart', async () => {
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, ['a', 'b', 'c'])
  await startWithWords(room, conns)
  await send(room, await join(room, 'watcher'), { type: 'PREDICT', targetId: 'b' })
  await submitAllClues(room, conns)
  const again = await restartRoom(storage)
  assert.deepEqual(again.predictions, { watcher: 'b' })
})

test('a vote can be changed and taken back until the last one is in', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  const { imposterId, crewIds } = await startWithWords(room, conns)
  await toVoting(room, conns)
  const [one, two] = crewIds as [string, string]
  const vote = (id: string, targetId: string) =>
    send(room, conns.get(id)!, { type: 'CAST_VOTE', targetId })

  await vote(one, two)
  await vote(one, imposterId)
  assert.equal(room.state.votes[one], imposterId)
  assert.equal(room.state.phase, 'voting')

  await send(room, conns.get(one)!, { type: 'CLEAR_VOTE' })
  assert.equal(room.state.votes[one], undefined)
  assert.equal(conns.get(two)!.lastState().players[one].hasVoted, false)

  await vote(two, imposterId)
  await vote(imposterId, one)
  assert.equal(room.state.phase, 'voting', 'the vote taken back is still owed')
  await vote(one, imposterId)
  assert.equal(room.state.phase, 'reveal')

  await send(room, conns.get(one)!, { type: 'CLEAR_VOTE' })
  await vote(one, two)
  assert.equal(room.state.votes[one], imposterId, 'closed votes stay closed')

  const votes = conns
    .get(one)!
    .lastState()
    .roundTimeline.filter((e: { kind: string }) => e.kind === 'vote')
  assert.equal(votes.length, 3, 'the timeline shows one vote each')
  const seqs = conns.get(one)!.lastState().roundTimeline.map((e: { seq: number }) => e.seq)
  assert.equal(new Set(seqs).size, seqs.length)
})

test('earlier clues are only ones already read out', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  await startWithWords(room, conns)
  await send(room, conns.get('a')!, { type: 'SUBMIT_CLUE', text: 'hidden' })
  assert.deepEqual(conns.get('b')!.lastState().earlierClues, [])
  await submitAllClues(room, conns, (id) => `clue${id}`)
  await send(room, conns.get(room.state.hostId)!, { type: 'CONTINUE_CLUE_REVEAL' })
  assert.equal(room.state.phase, 'clue_write')
  assert.deepEqual([...conns.get('b')!.lastState().earlierClues].sort(), ['cluea', 'clueb', 'cluec'])
})

test('a clue draft warns about the secret word and repeats, whatever the case', () => {
  assert.equal(clueWarning(' Apple ', 'apple', []), 'word')
  assert.equal(clueWarning('ROUND', 'apple', ['round']), 'repeat')
  assert.equal(clueWarning('red', 'apple', ['round']), null)
  assert.equal(clueWarning('', '', ['']), null)
  const slot = { round: 1, clueCycle: 1, voteSession: 0 }
  assert.notEqual(draftSlot('x', slot), draftSlot('x', { ...slot, clueCycle: 2 }))
  assert.notEqual(draftSlot('x', slot), draftSlot('y', slot))
})

test('the rules drawer uses the numbers the server plays by', () => {
  assert.deepEqual(RULE_NUMBERS, {
    callsPerRound: server.MAX_VOTE_CALLS_PER_ROUND,
    defenceSpeak: server.DEFENCE_SPEAK_SECONDS,
    defenceRethink: server.DEFENCE_RETHINK_SECONDS,
    defenceChanges: server.MAX_VOTE_CHANGES,
    finalGuess: server.FINAL_GUESS_SECONDS,
  })
})

test('every rule line has words in both languages, for every preset', () => {
  const read = (f: string) => JSON.parse(readFileSync(`src/i18n/locales/${f}`, 'utf8'))
  const en = read('en.json')
  const es = read('es.overrides.json')
  const has = (file: Record<string, Record<string, string>>, key: string) => {
    const [section, name] = key.split('.') as [string, string]
    return file[section]?.[name] ?? file[section]?.[`${name}_other`]
  }
  const everything = Object.fromEntries(
    Object.entries(PRESETS.classic).map(([k, v]) => [k, typeof v === 'boolean' ? true : v || 5])
  ) as typeof PRESETS.classic
  for (const settings of [...Object.values(PRESETS), everything]) {
    for (const { key } of ruleLines(settings as never, true)) {
      assert.ok(has(en, key), `${key} in English`)
      assert.ok(has(es, key), `${key} in Spanish`)
    }
  }
  const keys = (s: object) => ruleLines(s as never, false).map((l) => l.key)
  assert.ok(keys(PRESETS.classic).includes('rules.guess') === PRESETS.classic.finalGuess)
})
