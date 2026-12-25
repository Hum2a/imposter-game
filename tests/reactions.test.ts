import assert from 'node:assert/strict'
import { test } from 'node:test'

import { REACTION_WINDOW_MS, REACTIONS as SERVER, REACTIONS_PER_WINDOW } from '../server/src/game-rules.ts'
import { COOLDOWN_MS, muteReactions, REACTIONS, reactionsShown, SHOWN_MS, showReaction } from '../src/lib/reactions.ts'
import { joinAll, makeRoom, send, startWithWords, submitAllClues } from './helpers/room-harness.ts'

test('the same reactions on both sides, and nobody can be cut off by pressing as fast as the buttons allow', () => {
  assert.deepEqual([...REACTIONS], [...SERVER])
  assert.ok(Math.ceil(REACTION_WINDOW_MS / COOLDOWN_MS) <= REACTIONS_PER_WINDOW)
})

test('a reaction reaches everybody seated, a few at a time, and is never kept', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  const heard = (id: string) => conns.get(id)!.sent.map((m: unknown) => (typeof m === 'string' ? JSON.parse(m) : m)).filter((m: { type?: string }) => m.type === 'REACTION')
  await send(room, conns.get('a')!, { type: 'REACT', reaction: 'laugh' })
  assert.deepEqual(heard('b'), [{ type: 'REACTION', playerId: 'a', reaction: 'laugh' }])
  assert.equal(heard('a').length, 1)
  for (const bad of ['fuck', '__proto__', null, 7, { a: 1 }]) await send(room, conns.get('a')!, { type: 'REACT', reaction: bad })
  assert.equal(heard('b').length, 1)
  for (let i = 0; i < 20; i++) await send(room, conns.get('a')!, { type: 'REACT', reaction: 'clap' })
  assert.equal(heard('b').length, REACTIONS_PER_WINDOW)
  await send(room, conns.get('b')!, { type: 'REACT', reaction: 'eyes' })
  assert.equal(heard('c').length, REACTIONS_PER_WINDOW + 1, 'the limit is per player')
  assert.ok(!JSON.stringify(room.state).includes('"eyes"'))
})

test('no reactions while clues are secret, none from hidden players', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  const count = () => conns.get('c')!.sent.filter((m: unknown) => JSON.stringify(m).includes('REACTION')).length
  await startWithWords(room, conns)
  await send(room, conns.get('a')!, { type: 'REACT', reaction: 'liar' })
  assert.equal(count(), 0)
  await submitAllClues(room, conns)
  assert.equal(room.state.phase, 'clue_reveal')
  await send(room, conns.get('a')!, { type: 'REACT', reaction: 'liar' })
  assert.equal(count(), 1)
  room.state.players.b.muted = true
  await send(room, conns.get('b')!, { type: 'REACT', reaction: 'liar' })
  assert.equal(count(), 1)
  room.state.players.a.isSpectator = true
  await send(room, conns.get('a')!, { type: 'REACT', reaction: 'liar' })
  assert.equal(count(), 1)
})

test('one per player on screen, gone after a moment, and none when hidden', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  showReaction('a', 'laugh')
  t.mock.timers.tick(SHOWN_MS / 2)
  showReaction('a', 'nice')
  showReaction('b', 'eyes')
  assert.deepEqual(reactionsShown().map((s) => s.reaction), ['nice', 'eyes'])
  t.mock.timers.tick(SHOWN_MS / 2)
  assert.equal(reactionsShown().length, 2, 'the first timer leaves the second reaction alone')
  t.mock.timers.tick(SHOWN_MS / 2)
  assert.equal(reactionsShown().length, 0)
  showReaction('a', 'laugh')
  muteReactions(true)
  showReaction('b', 'laugh')
  assert.equal(reactionsShown().length, 0)
  muteReactions(false)
})
