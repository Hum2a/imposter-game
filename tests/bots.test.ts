import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { connect, disconnect, join, joinAll, makeRoom, restartRoom, send } from './helpers/room-harness.ts'
import { pickClueMutator, validateClueText, type ClueMutator } from '../server/src/game-rules.ts'
import { WORD_PACKS } from '../server/src/word-packs.ts'
// The harness registers the loader that resolves the server's own imports.
const { BOT_NAMES, botClue, botGuess, botVote, MAX_BOTS } = await import('../server/src/bots.ts')

const SECRET = 'a-test-secret-that-is-long-enough-0123'
const WORDS = Object.values(WORD_PACKS).flatMap((p) => p.pairs.flat())

const view = (over: Record<string, unknown> = {}) => ({
  viewerId: 'bot:0',
  word: 'Pizza',
  imposterWord: '',
  players: { 'bot:0': { id: 'bot:0' }, ada: { id: 'ada' }, bob: { id: 'bob' }, cat: { id: 'cat' } },
  revealedClues: { 'bot:0': 'slice', ada: 'cheese', bob: 'oven', cat: 'kettle' },
  suspicion: {},
  clueCycle: 5,
  gameSettings: { maxClueRounds: 5, wagers: false },
  scores: {},
  mutator: null,
  innocentId: null,
  clueStrictWord: true,
  ...over,
})

async function table(t: TestContext, bots: number, env: Record<string, string> = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const storage = new Map<string, string>()
  const room = makeRoom(env, storage)
  const conns = await joinAll(room, ['ada'])
  const host = conns.get('ada')!
  for (let i = 0; i < bots; i++) await send(room, host, { type: 'ADD_BOT' })
  return { room, host, storage }
}
const botIds = (room: { state: { players: Record<string, { isBot?: boolean }> } }) =>
  Object.keys(room.state.players).filter((id) => room.state.players[id]!.isBot)

test('every pack word has its own clues, and every twist can be met', () => {
  for (const word of WORDS) {
    const own = new Set<string>()
    for (let i = 0; i < 60; i++) own.add(botClue(view({ word }), []))
    assert.equal(own.size, 4, `${word}: ${[...own]}`)
    for (const clue of own) assert.ok(!word.toLowerCase().split(' ').includes(clue), clue)
  }
  let mutator: ClueMutator | null = null
  for (let i = 0; i < 3000; i++) {
    mutator = pickClueMutator(mutator)
    const word = i % 5 === 0 ? 'Zeppelin' : WORDS[i % WORDS.length]!
    const clue = botClue(view({ word, mutator }), [])
    assert.ok('ok' in validateClueText(clue, true, mutator), `${word} ${JSON.stringify(mutator)} ${clue}`)
  }
})

test('a bot does not repeat its own clues', () => {
  const used: string[] = []
  for (let i = 0; i < 10; i++) {
    const clue = botClue(view(), used)
    assert.ok(!used.includes(clue))
    used.push(clue)
  }
})

test('votes are better than luck but far from perfect', () => {
  let right = 0
  for (let i = 0; i < 2000; i++) if (botVote(view()).targetId === 'cat') right++
  assert.ok(right > 1000 && right < 1980, `${right} of 2000`)
  // With nothing to go on, everyone is about as likely.
  const blank = { revealedClues: { ada: 'zig', bob: 'zag', cat: 'zog' } }
  right = 0
  for (let i = 0; i < 2000; i++) if (botVote(view(blank)).targetId === 'cat') right++
  assert.ok(right > 500 && right < 850, `${right} of 2000`)
  for (let i = 0; i < 200; i++) assert.notEqual(botVote(view({ innocentId: 'cat' })).targetId, 'cat')
})

test('a caught bot sometimes works out the word, and never guesses its own', () => {
  const caught = view({ word: '', imposterWord: 'Burger', revealedClues: { ada: 'cheese', bob: 'oven' } })
  const guesses = Array.from({ length: 1000 }, () => botGuess(caught))
  const right = guesses.filter((g) => g === 'pizza').length
  assert.ok(right > 400 && right < 800, `${right} of 1000`)
  assert.ok(!guesses.includes('burger'))
})

test('only the host adds and removes bots, only in the lobby, up to the limit', async (t) => {
  const { room, host } = await table(t, MAX_BOTS + 2)
  assert.equal(botIds(room).length, MAX_BOTS)
  assert.deepEqual(botIds(room).map((id) => room.state.players[id].name), BOT_NAMES)
  assert.ok(BOT_NAMES.every((n: string) => n.endsWith('(bot)')))
  const guest = await join(room, 'bob')
  await send(room, guest, { type: 'REMOVE_BOT', targetId: 'bot:0' })
  await send(room, host, { type: 'REMOVE_BOT', targetId: 'bob' })
  assert.equal(botIds(room).length, MAX_BOTS)
  assert.ok(room.state.players.bob, 'people cannot be removed this way')
  await send(room, host, { type: 'REMOVE_BOT', targetId: 'bot:1' })
  await send(room, guest, { type: 'ADD_BOT' })
  assert.equal(botIds(room).length, MAX_BOTS - 1)
  await send(room, host, { type: 'ADD_BOT' })
  assert.ok(room.state.players['bot:1'], 'the free name is used again')
  await send(room, host, { type: 'START_GAME' })
  await send(room, host, { type: 'REMOVE_BOT', targetId: 'bot:0' })
  assert.equal(botIds(room).length, MAX_BOTS)
})

test('nobody can take a bot seat', async (t) => {
  const { room } = await table(t, 1)
  const thief = connect(room)
  await send(room, thief, { type: 'JOIN', userId: 'bot:0', name: 'x', seatKey: 'k'.repeat(32) })
  assert.equal(room.state.players['bot:0'].name, BOT_NAMES[0])
  assert.equal(thief.lastState().viewerId, null)
})

test('one person and bots play whole rounds, and nothing is signed for history', async (t) => {
  const { room, host } = await table(t, 3, { ROUND_RESULT_SECRET: SECRET })
  await send(room, host, { type: 'SET_GAME_SETTINGS', strictTurnOrder: true, clueMutators: true })
  const endings = new Set<string>()
  await send(room, host, { type: 'START_GAME' })
  for (let i = 0; i < 4000 && endings.size < 3; i++) {
    const { phase, currentTurnId } = room.state
    if (phase === 'clue_write' && currentTurnId === 'ada') {
      // Twists are covered elsewhere; let the person off so the round moves on.
      room.state.mutator = null
      await send(room, host, { type: 'SUBMIT_CLUE', text: 'thing' })
    } else if (phase === 'clue_reveal') await send(room, host, { type: 'CALL_VOTE' })
    else if (phase === 'voting' && !room.state.players.ada.hasVoted) {
      await send(room, host, { type: 'CAST_VOTE', targetId: 'bot:0' })
    } else if (phase === 'reveal') {
      endings.add(room.state.revealReason)
      assert.equal(host.lastState().signedResults, false)
      assert.equal(room.receipts.size, 0)
      await send(room, host, { type: 'NEXT_ROUND' })
    } else t.mock.timers.tick(1000)
  }
  assert.deepEqual([...endings].sort(), ['caught_imposter', 'imposter_stole', 'wrong_accusation'])
})

test('a bot is given only what its own seat may see', async (t) => {
  const { room, host } = await table(t, 4)
  await send(room, host, { type: 'START_GAME' })
  const seen: { id: string; view: Record<string, never> }[] = []
  const original = room.serializeForViewer.bind(room)
  room.serializeForViewer = (id: string) => {
    const v = original(id)
    if (id?.startsWith('bot:')) seen.push({ id, view: JSON.parse(JSON.stringify(v)) })
    return v
  }
  await send(room, host, { type: 'SUBMIT_CLUE', text: 'thing' })
  t.mock.timers.tick(6_000)
  await send(room, host, { type: 'CALL_VOTE' })
  t.mock.timers.tick(6_000)
  assert.ok(seen.length >= 8)
  for (const { id, view } of seen as { id: string; view: Record<string, any> }[]) { // eslint-disable-line @typescript-eslint/no-explicit-any
    assert.ok(!view.word || !view.imposterWord, 'never both words')
    assert.ok(Object.keys(view.votes).every((v) => v === id))
    for (const p of Object.values(view.players) as { id: string; isImposter: boolean }[]) {
      if (p.id !== id) assert.equal(p.isImposter, false)
    }
  }
})

test('bots never host, and a room with only bots left clears', async (t) => {
  const { room, host } = await table(t, 3)
  const guest = await join(room, 'bob')
  await send(room, host, { type: 'START_GAME' })
  disconnect(room, host)
  t.mock.timers.tick(45_000)
  assert.equal(room.state.hostId, 'bob')
  disconnect(room, guest)
  t.mock.timers.tick(45_000)
  assert.deepEqual(room.state.players, {})
  assert.equal(room.state.phase, 'lobby')
})

test('bots survive a restart and carry on playing', async (t) => {
  const { room, host, storage } = await table(t, 3)
  await send(room, host, { type: 'START_GAME' })
  await new Promise<void>((resolve) => setImmediate(resolve))
  const next = await restartRoom(storage)
  t.mock.timers.tick(6_000)
  assert.equal(botIds(next).length, 3)
  assert.equal(Object.keys(next.privateClues).length, 3)
})
