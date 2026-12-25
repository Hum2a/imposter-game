import assert from 'node:assert/strict'
import { test } from 'node:test'

import { outcomeFor, roundAwards } from '../src/lib/round-awards.ts'
import type { Player } from '../src/types/game.ts'

const p = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, name: id, avatar: '', isImposter: false, isSpectator: false, role: null, ...extra }) as Player
const table = (...list: Player[]) => Object.fromEntries(list.map((x) => [x.id, x]))
const players = table(p('ada'), p('bob'), p('cat'), p('imp', { isImposter: true }), p('eye', { isSpectator: true }))

test('awards come from the votes', () => {
  const caught = { players, votes: { ada: 'imp', bob: 'imp', cat: 'ada', imp: 'ada' }, winner: 'crew', revealReason: 'caught_imposter' } as const
  assert.deepEqual(roundAwards(caught), [
    { id: 'sharp', names: ['ada', 'bob'] },
    { id: 'herring', names: ['ada'] },
  ])
  const fooled = { players, votes: { ada: 'bob', bob: '__SKIP__', cat: 'bob', imp: 'bob' }, winner: 'imposter', revealReason: 'wrong_accusation' } as const
  assert.deepEqual(roundAwards(fooled), [
    { id: 'smooth', names: ['imp'] },
    { id: 'herring', names: ['bob'] },
  ])
  assert.deepEqual(roundAwards({ ...caught, votes: { __proto__: 'x' } as never }), [])
  assert.deepEqual(roundAwards({ ...caught, winner: null, revealReason: 'twist' }), [])
})

test('each side gets its own ending', () => {
  const crewWin = { players, votes: {}, winner: 'crew', revealReason: 'caught_imposter' } as const
  assert.equal(outcomeFor(players.ada, crewWin), 'won')
  assert.equal(outcomeFor(players.imp, crewWin), 'lost')
  assert.equal(outcomeFor(p('dee', { role: 'decoy' }), crewWin), 'lost')
  assert.equal(outcomeFor(players.eye, crewWin), 'neutral')
  assert.equal(outcomeFor(undefined, crewWin), 'neutral')
  const jester = { ...crewWin, winner: null, revealReason: 'jester_won' } as const
  assert.equal(outcomeFor(p('jo', { role: 'jester' }), jester), 'won')
  assert.equal(outcomeFor(players.ada, jester), 'lost')
  assert.equal(outcomeFor(players.ada, { ...crewWin, winner: null, revealReason: 'too_few_players' }), 'neutral')
})
