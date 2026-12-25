import assert from 'node:assert/strict'
import { test } from 'node:test'

import { awardNames, outcomeFor, roundAwards } from '../src/lib/round-awards.ts'
import { halves, resultText } from '../src/lib/result-card.ts'
import type { Player } from '../src/types/game.ts'

const p = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, name: id, avatar: '', isImposter: false, isSpectator: false, role: null, ...extra }) as Player
const table = (...list: Player[]) => Object.fromEntries(list.map((x) => [x.id, x]))
const players = table(p('ada'), p('bob'), p('cat'), p('imp', { isImposter: true }), p('eye', { isSpectator: true }))

test('awards come from the votes', () => {
  const caught = { players, votes: { ada: 'imp', bob: 'imp', cat: 'ada', imp: 'ada' }, winner: 'crew', revealReason: 'caught_imposter' } as const
  assert.deepEqual(roundAwards(caught), [
    { id: 'detective', names: ['ada', 'bob'] },
    { id: 'suspicious', names: ['ada', 'imp'] },
  ])
  const fooled = { players, votes: { ada: 'bob', bob: '__SKIP__', cat: 'bob', imp: 'bob' }, winner: 'imposter', revealReason: 'wrong_accusation' } as const
  assert.deepEqual(roundAwards(fooled), [
    { id: 'suspicious', names: ['bob'] },
    { id: 'smooth', names: ['imp'] },
  ])
  assert.deepEqual(roundAwards({ ...caught, votes: { __proto__: 'x' } as never }), [])
  assert.deepEqual(roundAwards({ ...caught, winner: null, revealReason: 'twist' }), [])
})

test('clues and suspicion settle who was best, and close calls are shared or skipped', () => {
  const round = {
    players,
    votes: { ada: 'imp', bob: 'imp', cat: 'ada', imp: 'ada' },
    winner: 'crew',
    revealReason: 'caught_imposter',
    revealedClues: { ada: 'wet', bob: 'salty', cat: 'big', imp: 'blue', eye: 'x' },
    suspicion: { imp: 2, cat: 1 },
    pointing: { bob: 'imp', ada: 'cat' },
  } as const
  assert.deepEqual(roundAwards(round), [
    { id: 'detective', names: ['bob'] },
    { id: 'suspicious', names: ['imp'] },
    { id: 'clue', names: ['bob'], clue: 'salty' },
  ])
  const clueAward = (over: object) => roundAwards({ ...round, ...over }).find((a) => a.id === 'clue')
  assert.equal(clueAward({ votes: {}, suspicion: {} }), undefined, 'nobody drew any heat')
  assert.equal(clueAward({ revealedClues: { ada: '', imp: 'blue' } }), undefined, 'the imposter cannot win it')
  // Bob and Cat both clean and both right: shared, with no single clue to quote.
  assert.deepEqual(clueAward({ suspicion: {}, votes: { bob: 'imp', cat: 'imp', imp: 'ada' } }), { id: 'clue', names: ['bob', 'cat'] })
  assert.equal(awardNames({ id: 'clue', names: ['a', 'b', 'c', 'd', 'e'] }), 'a, b, c +2')
})

test('the shared result is only what the table saw', () => {
  const text = resultText({
    verdict: 'Caught!', imposters: 'The imposter: Imp', words: [{ label: 'Crew word', word: 'Sea' }],
    awards: [{ title: 'Best clue', names: 'Bob' }], scores: [{ name: 'Bob', points: '3 points' }], url: 'x.test',
  })
  assert.equal(text, '🕵️ Caught!\nThe imposter: Imp\nCrew word: Sea\n🏅 Best clue: Bob\nBob: 3 points\nx.test')
})

test('a long word goes over two lines', () => {
  assert.deepEqual(halves('a very long phrase'), ['a very long', 'phrase'])
  assert.deepEqual(halves('unbroken'), ['unbroken'])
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
