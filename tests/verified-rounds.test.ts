import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { before, beforeEach, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import {
  join,
  joinAll,
  makeRoom,
  send,
  startWithWords,
  submitAllClues,
  type FakeConnection,
} from './helpers/room-harness.ts'
import { signRoundResults, type RoundReceipt, type RoundResult } from '../server/src/round-receipt.ts'

const SECRET = 'test-only-round-secret-0123456789abcdef'
const ADA = '00000000-0000-4000-8000-00000000000a'
const BOB = '00000000-0000-4000-8000-00000000000b'
const CAT = '00000000-0000-4000-8000-00000000000c'

let db: PGlite

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  // The parts of Supabase these migrations rely on.
  await db.exec(`
    create role authenticated; create role service_role; create role anon;
    create schema auth; create schema extensions; create schema vault;
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table vault.decrypted_secrets (name text, decrypted_secret text);
    grant usage on schema public, auth to authenticated, anon;
    alter default privileges in schema public grant all on tables to authenticated, anon;
  `)
  for (const file of [
    '003_player_rounds',
    '005_player_rounds_reveal_reason',
    '006_player_stats',
    '007_player_rounds_enrichment',
  ]) {
    await db.exec(migration(file))
  }
  await db.exec(`insert into player_rounds (user_id, round_index, winner, was_imposter)
    values ('${CAT}', 1, 'crew', false)`)
  await db.exec(migration('011_verified_player_rounds'))
  await db.exec(migration('011_verified_player_rounds')) // safe to run twice
})

const migration = (name: string) =>
  readFileSync(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), 'utf8')

beforeEach(async () => {
  await db.exec(`reset role; delete from player_rounds where user_id <> '${CAT}';
    delete from player_stats where user_id <> '${CAT}'; delete from vault.decrypted_secrets;
    insert into vault.decrypted_secrets values ('round_result_secret', '${SECRET}')`)
})

async function as<T>(uid: string | null, run: () => Promise<T>): Promise<T> {
  await db.exec(`set test.uid = '${uid ?? ''}'; set role authenticated`)
  try {
    return await run()
  } finally {
    await db.exec('reset role')
  }
}

const record = async (uid: string | null, r: RoundReceipt) =>
  as(uid, async () => {
    const res = await db.query<{ ok: boolean }>('select record_verified_round($1, $2) as ok', [
      r.payload,
      r.signature,
    ])
    return res.rows[0]!.ok
  })

const rounds = async (uid: string) =>
  (await db.query<Record<string, unknown>>('select * from player_rounds where user_id = $1', [uid]))
    .rows
const stats = async (uid: string) =>
  (await db.query<Record<string, unknown>>('select * from player_stats where user_id = $1', [uid]))
    .rows[0]

function receiptOf(conn: FakeConnection): RoundReceipt | undefined {
  const raw = conn.sent.filter((m) => m.includes('"ROUND_RECEIPT"')).at(-1)
  return raw ? (JSON.parse(raw) as RoundReceipt) : undefined
}

async function playedRound(env: Record<string, string> = { ROUND_RESULT_SECRET: SECRET }) {
  const room = makeRoom(env)
  const conns = await joinAll(room, [ADA, BOB, CAT])
  const roles = await startWithWords(room, conns)
  const watcher = await join(room, 'watcher')
  await submitAllClues(room, conns)
  await send(room, conns.get(ADA)!, { type: 'CALL_VOTE' })
  for (const [id, conn] of conns) {
    const targetId = id === roles.imposterId ? roles.crewIds[0] : roles.imposterId
    await send(room, conn, { type: 'CAST_VOTE', targetId })
  }
  assert.equal(room.state.phase, 'reveal')
  for (let i = 0; i < 50 && env.ROUND_RESULT_SECRET && !receiptOf(conns.get(CAT)!); i++) {
    await new Promise((r) => setTimeout(r, 5))
  }
  room.endGame() // stops timers
  return { room, conns, watcher, ...roles }
}

test('the room gives each player only their own signed result, and the database accepts it', async () => {
  const { conns, watcher, imposterId } = await playedRound()
  assert.equal(receiptOf(watcher), undefined, 'spectators did not play')
  for (const uid of [ADA, BOB]) {
    const receipt = receiptOf(conns.get(uid)!)!
    assert.equal(JSON.parse(receipt.payload).user_id, uid)
    assert.equal(await record(uid, receipt), true)
    const [row] = await rounds(uid)
    assert.equal(row!.verified, true)
    assert.equal(row!.winner, 'crew')
    assert.equal(row!.was_imposter, uid === imposterId)
    assert.equal(row!.player_count, 3)
    assert.equal(row!.voted_target_name !== null, true)
    const totals = await stats(uid)
    assert.equal(totals!.rounds_played, 1)
    assert.equal(totals!.verified_rounds, 1)
    assert.equal(totals!.verified_wins, uid === imposterId ? 0 : 1)
  }
  for (const conn of conns.values()) assert.ok(conn.sent.every((m) => !m.includes(SECRET)))
})

test('the same receipt counts once', async () => {
  const { conns } = await playedRound()
  const receipt = receiptOf(conns.get(ADA)!)!
  assert.equal(await record(ADA, receipt), true)
  assert.equal(await record(ADA, receipt), true)
  assert.equal((await rounds(ADA)).length, 1)
  assert.equal((await stats(ADA))!.rounds_played, 1)
})

test('changed, stolen, signed-out, expired and badly signed receipts are refused', async () => {
  const { conns } = await playedRound()
  const good = receiptOf(conns.get(ADA)!)!
  const flipped = good.payload.replace('"winner":"crew"', '"winner":"imposter"')
  assert.notEqual(flipped, good.payload)
  assert.equal(await record(ADA, { ...good, payload: flipped }), false)
  assert.equal(await record(BOB, good), false)
  assert.equal(await record(null, good), false)
  assert.equal(await record(ADA, { ...good, signature: '' }), false)

  const base = JSON.parse(good.payload) as RoundResult
  const old = { ...base, issued_at: base.issued_at - 90_000 }
  assert.equal(await record(ADA, (await signRoundResults([old], SECRET)).get(ADA)!), false)
  const wrongKey = await signRoundResults([base], 'another-secret-0123456789abcdef0123')
  assert.equal(await record(ADA, wrongKey.get(ADA)!), false)
  assert.equal((await rounds(ADA)).length, 0)
})

test('without a database secret nothing is accepted', async () => {
  const { conns } = await playedRound()
  await db.exec('delete from vault.decrypted_secrets')
  assert.equal(await record(ADA, receiptOf(conns.get(ADA)!)!), false)
})

test('a browser can save an unverified row but cannot claim verified or edit totals', async () => {
  const insert = (extra: string, value: string) =>
    as(ADA, () =>
      db.exec(`insert into player_rounds (user_id, round_index, winner, was_imposter${extra})
        values ('${ADA}', 1, 'crew', false${value})`)
    )
  await insert('', '')
  assert.equal((await rounds(ADA))[0]!.verified, false)
  assert.equal((await stats(ADA))!.verified_rounds, 0)
  await assert.rejects(insert(', verified', ', true'), /row-level security/)
  await assert.rejects(insert(', receipt_id', ', gen_random_uuid()'), /row-level security/)
  await as(ADA, () => db.exec(`update player_stats set wins_as_crew = 999`))
  await as(ADA, () => db.exec(`update player_rounds set verified = true`))
  assert.equal((await stats(ADA))!.wins_as_crew, 1)
  assert.equal((await rounds(ADA))[0]!.verified, false)
  await assert.rejects(
    as(BOB, () => db.exec(`insert into player_stats (user_id, wins_as_crew) values ('${BOB}', 9)`)),
    /row-level security/
  )
})

test('rows from before the migration are kept as unverified', async () => {
  const [row] = await rounds(CAT)
  assert.equal(row!.verified, false)
  assert.equal((await stats(CAT))!.rounds_played, 1)
})

test('a room without a signing secret says so and sends no receipts', async () => {
  for (const env of [{}, { ROUND_RESULT_SECRET: 'short' }] as Record<string, string>[]) {
    const { conns } = await playedRound(env)
    const conn = conns.get(ADA)!
    assert.equal(receiptOf(conn), undefined)
    assert.equal(conn.states().find((s) => s.phase === 'reveal')!.signedResults, false)
  }
})

test('the key can be changed the way docs/SECRETS.md says', async () => {
  const base = JSON.parse(receiptOf((await playedRound()).conns.get(ADA)!)!.payload) as RoundResult
  const next = 'the-next-test-only-secret-0123456789ab'
  const receipt = async (key: string, id: string) => (await signRoundResults([{ ...base, receipt_id: id }], key)).get(ADA)!
  const id = (n: number) => `00000000-0000-4000-8000-0000000000f${n}`
  // The game server has the new key, the database not yet: refused, so the app saves it unverified.
  assert.equal(await record(ADA, await receipt(next, id(1))), false)
  await db.exec(`update vault.decrypted_secrets set decrypted_secret = '${next}' where name = 'round_result_secret'`)
  assert.equal(await record(ADA, await receipt(next, id(2))), true)
  assert.equal(await record(ADA, await receipt(SECRET, id(3))), false, 'the old key is worth nothing now')
})
