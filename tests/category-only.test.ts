import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import en from '../src/i18n/locales/en.json' with { type: 'json' }
import { WORD_PACKS, categoryFor } from '../server/src/word-packs.ts'
import { joinAll, makeRoom, send, submitAllClues } from './helpers/room-harness.ts'

const IDS = ['ada', 'bob', 'cat', 'dan']

async function table(t: TestContext, setup: Record<string, unknown>[] = [], ids = IDS) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const conns = await joinAll(room, ids)
  const host = conns.get('ada')!
  await send(room, host, { type: 'SET_GAME_SETTINGS', categoryOnly: true })
  for (const m of setup) await send(room, host, m)
  await send(room, host, { type: 'START_GAME' })
  const imposters = ids.filter((id) => room.state.players[id].isImposter)
  return { room, conns, host, imposters }
}

test('off by default, and a normal round has no category', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const conns = await joinAll(room, IDS)
  await send(room, conns.get('ada')!, { type: 'START_GAME' })
  assert.equal(room.state.category, null)
  assert.notEqual(room.state.imposterWord, '')
})

test('every pack word has a category the client can name', () => {
  for (const pack of Object.values(WORD_PACKS)) {
    for (const [word] of pack.pairs) {
      const id = categoryFor(pack, word)
      assert.ok(id in en.categories, `${pack.id}/${word}: ${id}`)
      assert.ok(word in pack.categoryByWord)
    }
    for (const word of Object.keys(pack.categoryByWord)) {
      assert.ok(pack.pairs.some(([w]) => w === word), `${word} is not in ${pack.id}`)
    }
  }
})

test('each connection sees only its own side until reveal', async (t) => {
  const { room, conns, host, imposters } = await table(t, [
    { type: 'SET_NEXT_WORDS', word: 'Zebracrew', imposterWord: 'Decoyword', category: 'Stripy things' },
  ])
  await submitAllClues(room, conns)
  await send(room, host, { type: 'CALL_VOTE' })
  const crew = IDS.find((id) => !imposters.includes(id))!
  for (const [id, conn] of conns) {
    await send(room, conn, { type: 'CAST_VOTE', targetId: id === imposters[0] ? crew : imposters[0] })
  }
  assert.equal(room.state.phase, 'final_guess')
  for (const [id, conn] of conns) {
    const live = conn.states().filter((s) => s.phase !== 'lobby')
    assert.ok(live.length >= 4)
    for (const v of live) {
      const raw = JSON.stringify(v)
      const isImposter = imposters.includes(id)
      assert.equal(raw.includes('Zebracrew'), !isImposter)
      assert.equal(raw.includes('Stripy'), isImposter)
      assert.ok(!raw.includes('Decoyword'), 'the decoy is never dealt')
    }
  }
  await send(room, conns.get(imposters[0]!)!, { type: 'SUBMIT_GUESS', text: 'nope' })
  for (const conn of conns.values()) {
    assert.deepEqual(conn.lastState().category, { text: 'Stripy things' })
    assert.equal(conn.lastState().word, 'Zebracrew')
  }
})

test('two imposters get the same category', async (t) => {
  const ids = [...IDS, 'eve', 'fay', 'gus']
  const { room, conns, imposters } = await table(t, [{ type: 'SET_GAME_SETTINGS', twoImposters: true }], ids)
  assert.equal(imposters.length, 2)
  assert.ok(room.state.category.id)
  for (const id of ids) {
    assert.deepEqual(conns.get(id)!.lastState().category, imposters.includes(id) ? room.state.category : null)
  }
})

test('host words: rolled pairs keep their category, typed ones may have none', async (t) => {
  await t.test('rolled', async (t) => {
    const { room } = await table(t, [
      { type: 'SET_WORD_PACK', packId: 'nature' },
      { type: 'ROLL_PACK_PAIR' },
    ])
    const pack = WORD_PACKS.nature!
    assert.deepEqual(room.state.category, { id: categoryFor(pack, room.state.word) })
    assert.ok(pack.pairs.some(([word]) => word === room.state.word))
  })
  await t.test('typed', async (t) => {
    const { room } = await table(t, [{ type: 'SET_NEXT_WORDS', word: 'apple', imposterWord: 'pear' }])
    assert.equal(room.state.category, null)
  })
})

test('a category that gives the crew word away is refused', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const conns = await joinAll(room, ['ada'])
  const host = conns.get('ada')!
  await send(room, host, { type: 'SET_NEXT_WORDS', word: 'Apple', imposterWord: 'pear', category: 'an apple!' })
  assert.equal(room.state.hasCustomNextRound, false)
  assert.ok(host.sent.at(-1)!.includes('INVALID_NEXT_WORDS'))
})

test('a new pair each cycle brings its own category', async (t) => {
  const { room, conns, host } = await table(t, [
    { type: 'SET_GAME_SETTINGS', newWordPairEachClueCycle: true },
    { type: 'SET_NEXT_WORDS', word: 'apple', imposterWord: 'pear' },
    { type: 'SET_WORD_PACK', packId: 'food' },
  ])
  await submitAllClues(room, conns)
  await send(room, host, { type: 'CONTINUE_CLUE_REVEAL' })
  assert.deepEqual(room.state.category, { id: 'food' })
  assert.equal(room.state.imposterWord, '')
})

test('a family pack always blocks rude words, even ones queued before it was picked', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const conns = await joinAll(room, IDS)
  const host = conns.get('ada')!
  const rude = { type: 'SET_NEXT_WORDS', word: 'shit', imposterWord: 'pear' }
  const refused = () => host.sent.filter((m) => m.includes('WORDS_PROFANITY')).length
  await send(room, host, rude)
  assert.equal(room.state.hasCustomNextRound, true, 'the filter is off for other packs')
  await send(room, host, { type: 'SET_WORD_PACK', packId: 'kids' })
  assert.equal(room.state.hasCustomNextRound, false)
  assert.equal(refused(), 1)
  await send(room, host, rude)
  assert.equal(room.state.hasCustomNextRound, false)
  assert.equal(refused(), 2)

  await send(room, host, { type: 'START_GAME' })
  await send(room, host, { type: 'SUBMIT_CLUE', text: 'shit' })
  assert.ok(host.sent.at(-1)!.includes('CLUE_PROFANITY'))
})
