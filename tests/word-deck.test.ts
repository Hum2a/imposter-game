import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test, type TestContext } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { joinAll, makeRoom, restartRoom, send, type FakeConnection } from './helpers/room-harness.ts'
import { WORD_PACKS, WORD_LEVELS, pairKey, pairsAtLevel } from '../server/src/word-packs.ts'
import { PAIR_RATINGS } from '../server/src/game-rules.ts'
import { PAIR_RATINGS as CLIENT_RATINGS } from '../src/types/game.ts'
import { WORD_LEVELS as CLIENT_LEVELS } from '../src/data/presets.ts'

const SECRET = 'test-only-round-secret-0123456789abcdef'
const IDS = ['ada', 'bob', 'cat']

async function table(t: TestContext, packId = 'games', env: Record<string, string> = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const storage = new Map<string, string>()
  const room = makeRoom(env, storage)
  const conns = await joinAll(room, IDS)
  const host = conns.get('ada')!
  await send(room, host, { type: 'SET_WORD_PACK', packId })
  /** Play a round to its reveal and return the pair. */
  const round = async (r = room) => {
    if (r.state.phase === 'lobby') r.startGame()
    else await r.nextRound()
    const key = pairKey([r.state.word, r.state.imposterWord])
    r.finishRound('crew', 'caught_imposter')
    return key
  }
  return { room, conns, host, storage, round }
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 20))
const feedback = (conn: FakeConnection) => conn.sent.filter((m) => m.includes('PAIR_FEEDBACK'))

test('client and server agree on levels and ratings', () => {
  assert.deepEqual([...CLIENT_LEVELS], [...WORD_LEVELS])
  assert.deepEqual([...CLIENT_RATINGS], [...PAIR_RATINGS])
})

test('levels split every pack, and a thin slice falls back to the whole pack', () => {
  for (const pack of Object.values(WORD_PACKS)) {
    const easy = pairsAtLevel(pack, 'easy')
    const hard = pairsAtLevel(pack, 'hard')
    for (const pairs of [easy, hard]) assert.ok(pairs.length >= 5, pack.id)
    if (easy.length < pack.pairs.length && hard.length < pack.pairs.length) {
      assert.equal(easy.length + hard.length, pack.pairs.length)
    }
  }
  const food = pairsAtLevel(WORD_PACKS.classic!, 'easy').map(pairKey)
  assert.ok(food.includes('Pizza / Burger') && !food.includes('Lemon / Lime'))
})

test('no pair repeats until the pack is used up, and never twice running', async (t) => {
  const { room, round, storage, host } = await table(t)
  const size = WORD_PACKS.games!.pairs.length
  const played: string[] = []
  for (let i = 0; i < size; i++) played.push(await round())
  assert.equal(new Set(played).size, size)
  await send(room, host, { type: 'BACK_TO_LOBBY' })
  assert.equal(host.lastState().pairsLeft, 0)
  for (let i = 0; i < size * 3; i++) {
    played.push(await round())
    assert.notEqual(played.at(-1), played.at(-2))
  }
  assert.equal(new Set(played.slice(size, size * 2)).size, size, 'the second time through too')

  await new Promise<void>((resolve) => setImmediate(resolve))
  const again = await restartRoom(storage)
  assert.deepEqual(again.usedPairs, room.usedPairs, 'a restart remembers')
})

test('other packs keep their place, and the host’s own words stay out of the deck', async (t) => {
  const { room, round, host } = await table(t)
  await round()
  await send(room, host, { type: 'BACK_TO_LOBBY' })
  assert.equal(host.lastState().pairsLeft, 5)
  await send(room, host, { type: 'SET_NEXT_WORDS', word: 'Chess', imposterWord: 'Checkers' })
  room.usedPairs = []
  await round()
  assert.deepEqual(room.usedPairs, [])
  assert.equal(room.state.pairPackId, null)
  await send(room, host, { type: 'RATE_PAIR', rating: 'good' })
  assert.deepEqual(room.state.pairRatings, {}, 'own words cannot be rated')
  await send(room, host, { type: 'BACK_TO_LOBBY' })

  await send(room, host, { type: 'ROLL_PACK_PAIR' })
  assert.equal(room.usedPairs.length, 0, 'rolling is not playing')
  await send(room, host, { type: 'SET_WORD_PACK', packId: 'food' })
  const rolled = await round()
  assert.deepEqual(room.usedPairs, [rolled])
  assert.equal(room.state.pairPackId, 'games', 'the pack it was rolled from')
})

test('the list of used pairs never reaches a player', async (t) => {
  const { room, conns, round } = await table(t)
  await round()
  await room.nextRound()
  for (const conn of conns.values()) {
    assert.ok(conn.sent.every((m) => !m.includes('usedPairs')))
    const now = conn.lastState()
    assert.equal(now.pairsLeft, undefined)
  }
})

test('the difficulty setting is obeyed', async (t) => {
  const { room, round, host } = await table(t, 'classic')
  await send(room, host, { type: 'SET_GAME_SETTINGS', wordLevel: 'nonsense' })
  assert.equal(room.state.gameSettings.wordLevel, 'any')
  await send(room, host, { type: 'SET_GAME_SETTINGS', wordLevel: 'hard' })
  const hard = new Set(pairsAtLevel(WORD_PACKS.classic!, 'hard').map(pairKey))
  for (let i = 0; i < 20; i++) assert.ok(hard.has(await round()))
})

test('ratings: one each, changeable, no spectators, no effect on the score', async (t) => {
  const { room, conns, host, round } = await table(t)
  await round()
  const before = JSON.stringify([room.state.scores, room.state.stats, room.state.roundPoints])
  await send(room, host, { type: 'RATE_PAIR', rating: 'easy' })
  await send(room, host, { type: 'RATE_PAIR', rating: 'hard' })
  await send(room, host, { type: 'RATE_PAIR', rating: 'constructor' })
  room.state.players.bob.isSpectator = true
  await send(room, conns.get('bob')!, { type: 'RATE_PAIR', rating: 'good' })
  assert.deepEqual(room.state.pairRatings, { ada: 'hard' })
  assert.equal(JSON.stringify([room.state.scores, room.state.stats, room.state.roundPoints]), before)
  await room.nextRound()
  assert.deepEqual(room.state.pairRatings, {})
  await send(room, host, { type: 'RATE_PAIR', rating: 'good' })
  assert.deepEqual(room.state.pairRatings, {}, 'only at reveal')
})

test('signed counts add up in the database, once, and only the dashboard can read them', async (t) => {
  const { room, conns, host, round } = await table(t, 'games', { ROUND_RESULT_SECRET: SECRET })
  t.mock.timers.reset()
  const key = await round()
  await send(room, host, { type: 'RATE_PAIR', rating: 'hard' })
  await send(room, conns.get('bob')!, { type: 'RATE_PAIR', rating: 'good' })
  await room.nextRound()
  // Signing takes as long as it takes on a busy machine.
  for (let i = 0; i < 200 && !feedback(host).length; i++) await new Promise((r) => setTimeout(r, 10))
  assert.equal(feedback(host).length, 1)
  assert.equal(feedback(conns.get('bob')!).length, 0)
  const { payload, signature } = JSON.parse(feedback(host)[0]!)
  // Whole ids only: a word such as "Bobsleigh" is fine.
  for (const id of IDS) assert.doesNotMatch(payload, new RegExp(`\\b${id}\\b`), 'no players in it')
  room.endGame()
  await flush()
  assert.equal(feedback(host).length, 1, 'nothing to send without votes')

  const db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    create role authenticated; create role service_role bypassrls; create role anon;
    create schema extensions; create schema vault;
    create extension pgcrypto with schema extensions;
    create table vault.decrypted_secrets (name text, decrypted_secret text);
    grant usage on schema public to authenticated, anon, service_role;
    alter default privileges in schema public grant all on tables to authenticated, anon;
  `)
  const sql = readFileSync(new URL('../supabase/migrations/013_pair_feedback.sql', import.meta.url), 'utf8')
  await db.exec(sql)
  await db.exec(sql) // safe to run twice
  const record = async (p: string, s: string) => {
    await db.exec('set role anon')
    const res = await db.query<{ ok: boolean }>('select record_pair_feedback($1, $2) as ok', [p, s])
    await db.exec('reset role')
    return res.rows[0]!.ok
  }
  assert.equal(await record(payload, signature), false, 'no secret set up yet')
  await db.exec(`insert into vault.decrypted_secrets values ('round_result_secret', '${SECRET}')`)
  assert.equal(await record(payload.replace('"hard":1', '"hard":9'), signature), false)
  assert.equal(await record(payload, signature), true)
  assert.equal(await record(payload, signature), true, 'sent twice, counted once')
  const { rows } = await db.query<Record<string, unknown>>('select * from pair_feedback')
  assert.equal(rows.length, 1)
  assert.equal(pairKey([rows[0]!.word as string, rows[0]!.partner as string]), key)
  assert.deepEqual([rows[0]!.easy, rows[0]!.good, rows[0]!.hard, rows[0]!.rounds], [0, 1, 1, 1])

  await db.exec(`insert into pair_feedback values ('x', 'a', 'b', 9, 1, 0, 5), ('x', 'c', 'd', 0, 9, 1, 5)`)
  await db.exec('set role service_role')
  const worst = await db.query<{ word: string; problem: string }>('select * from v_worst_pairs')
  assert.deepEqual(worst.rows.map((r) => [r.word, r.problem]), [['a', 'too easy'], ['c', 'too hard']])
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`)
    await assert.rejects(db.query('select * from pair_feedback'), /permission denied/)
    await assert.rejects(db.query('select * from v_worst_pairs'), /permission denied/)
  }
})
