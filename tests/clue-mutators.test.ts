import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pickClueMutator, validateClueText, type ClueMutator } from '../server/src/game-rules.ts'
import { sanitizeClueDraft } from '../src/lib/clue-input.ts'
import { joinAll, makeRoom, send, startWithWords } from './helpers/room-harness.ts'

const ok = (clue: string, mutator: ClueMutator, strict = false) =>
  'ok' in validateClueText(clue, strict, mutator)

test('banned letter and first letter ignore case and accents', () => {
  const noE: ClueMutator = { kind: 'banned_letter', value: 'e' }
  assert.ok(ok('Ocian', noE))
  for (const clue of ['ocean', 'ECHO', 'café', 'É']) assert.ok(!ok(clue, noE), clue)
  const startsA: ClueMutator = { kind: 'starts_with', value: 'a' }
  for (const clue of ['apple', 'Apple', 'árbol']) assert.ok(ok(clue, startsA), clue)
  assert.ok(!ok('banana', startsA))
})

test('emoji rounds take only emoji, even with letters-only clues switched on', () => {
  for (const clue of ['🍕', '🍕🔥', '👩‍🚀', '👍🏽', '🇪🇸', '❤️']) {
    assert.ok(ok(clue, { kind: 'emoji' }, true), clue)
    assert.equal(sanitizeClueDraft(`a ${clue}1!`, false, true), clue)
  }
  for (const clue of ['pizza', '🍕a', '1', '#', '\u200D', '\uFE0F']) {
    assert.ok(!ok(clue, { kind: 'emoji' }), JSON.stringify(clue))
  }
  assert.deepEqual(validateClueText('🍕', true), { err: 'CLUE_STRICT_REJECTED' })
})

test('other twists keep the letters-only rule, and rhymes are left to the table', () => {
  const rhyme: ClueMutator = { kind: 'rhyme', value: 'cake' }
  assert.ok(ok('dog', rhyme, true))
  assert.ok(!ok('ice-lake', rhyme, true))
})

test('all four kinds come up and never twice in a row', () => {
  const seen = new Set<string>()
  let last: ClueMutator | null = null
  for (let i = 0; i < 300; i++) {
    const next = pickClueMutator(last)
    assert.notEqual(next.kind, last?.kind)
    seen.add(next.kind)
    last = next
  }
  assert.equal(seen.size, 4)
})

test('a room shows the rule before writing, enforces it and picks a new one each round', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  assert.equal(room.state.gameSettings.clueMutators, false)
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  const host = conns.get('ada')!
  await send(room, host, { type: 'SET_GAME_SETTINGS', clueMutators: true })
  await startWithWords(room, conns)
  for (const conn of conns.values()) {
    assert.equal(conn.lastState().phase, 'clue_write')
    assert.deepEqual(conn.lastState().mutator, room.state.mutator)
    assert.ok(room.state.mutator)
  }
  room.state.mutator = { kind: 'starts_with', value: 'b' }
  await send(room, host, { type: 'SUBMIT_CLUE', text: 'apple' })
  assert.equal(room.privateClues.ada, undefined)
  assert.ok(host.sent.some((m: unknown) => JSON.stringify(m).includes('CLUE_MUTATOR_REJECTED')))
  for (const conn of conns.values()) await send(room, conn, { type: 'SUBMIT_CLUE', text: 'bat' })
  assert.equal(room.state.phase, 'clue_reveal')
  await send(room, host, { type: 'CONTINUE_CLUE_REVEAL' })
  assert.equal(room.state.phase, 'clue_write')
  assert.notEqual(room.state.mutator.kind, 'starts_with')
  await send(room, host, { type: 'END_GAME' })
  assert.equal(room.state.mutator, null)
})
