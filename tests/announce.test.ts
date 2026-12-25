import assert from 'node:assert/strict'
import { test } from 'node:test'

import { announcement } from '../src/lib/announce.ts'

const table = (over: object = {}, seats: Record<string, object> = {}) =>
  ({
    phase: 'clue_write',
    round: 2,
    players: Object.fromEntries(
      ['ada', 'bob', 'cat'].map((id) => [id, { id, name: id.toUpperCase(), ...seats[id] }])
    ),
    ...over,
  }) as never

const said = (before: never | null, now: never, me = 'ada') => {
  const a = announcement(before, now, me)
  return a && { key: a.key.replace('announce.', ''), ...a.values }
}

test('nothing is read out on arrival, or when nothing worth saying changed', () => {
  assert.equal(said(null, table()), null)
  assert.equal(said(table(), table({ suspicion: { bob: 3 } })), null)
})

test('each phase is named once, with whoever it is about', () => {
  assert.deepEqual(said(table({ phase: 'lobby' }), table()), { key: 'round', round: 2 })
  assert.deepEqual(said(table({ phase: 'voting' }), table()), { key: 'skipped' })
  assert.deepEqual(said(table(), table({ phase: 'clue_reveal' })), { key: 'clue_reveal' })
  const defence = table({ phase: 'defence', defendantId: 'bob' })
  assert.deepEqual(said(table({ phase: 'voting' }), defence), { key: 'defence', name: 'BOB' })
  assert.deepEqual(said(table({ phase: 'voting' }), defence, 'bob'), { key: 'defenceYou' })
  const guess = table({ phase: 'final_guess', accusedId: 'cat' })
  assert.deepEqual(said(table({ phase: 'voting' }), guess), { key: 'guess', name: 'CAT' })
})

test('counts go up out loud, without spectators or words', () => {
  const one = table({ cluesSubmitted: { ada: true, cat: true } }, { cat: { isSpectator: true } })
  assert.deepEqual(said(table({}, { cat: { isSpectator: true } }), one), { key: 'cluesIn', done: 1, total: 2 })
  assert.equal(said(one, table()), null, 'taking a clue back is not news')
  assert.equal(said(table(), table({ cluesSubmitted: { ada: true }, currentTurnId: 'bob' })), null, 'turn order says whose go it is')
  const vote = table({ phase: 'voting' }, { bob: { hasVoted: true } })
  assert.deepEqual(said(table({ phase: 'voting' }), vote), { key: 'votesIn', done: 1, total: 3 })
})

test('the vote is read out most accused first', () => {
  const votes = { ada: 'bob', bob: '__SKIP__', cat: 'bob' }
  const a = announcement(table({ phase: 'voting' }), table({ phase: 'reveal', votes }), 'ada')!
  assert.deepEqual(a.tally, [{ name: 'BOB', votes: 2 }, { name: null, votes: 1 }])
  assert.deepEqual(said(table(), table({ phase: 'reveal', votes: {} })), { key: 'over' })
})
