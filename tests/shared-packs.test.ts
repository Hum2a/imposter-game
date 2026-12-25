import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { checkPastedPairs, pairIssue } from '../src/lib/paste-word-pairs.ts'
import { BASE_BLOCK, STEMS } from '../server/src/word-profanity.ts'

test('pasted lines are checked one by one, and each problem names its line', () => {
  const { pairs, reports } = checkPastedPairs(
    [
      'Pizza, Burger',
      '# a note',
      'pizza | burger',
      'Burger, Pizza',
      'Lonely',
      'Tea, tea',
      'Cat, Cats',
      'shit, pear',
      '',
      `${'x'.repeat(41)}, short`,
      'Goat, Boat',
    ].join('\n')
  )
  assert.deepEqual(
    reports.map((r) => [r.line, r.issue]),
    [
      [3, 'duplicate'],
      [4, 'reversed'],
      [5, 'format'],
      [6, 'same'],
      [7, 'similar'],
      [8, 'rude'],
      [10, 'long'],
    ]
  )
  assert.equal(reports[1]!.text, 'Burger, Pizza')
  assert.deepEqual(pairs.map((p) => p.crew), ['Pizza', 'Cat', 'shit', 'x'.repeat(40), 'Goat'])
})

test('nearly the same word is spotted without flagging good pairs', () => {
  for (const [a, b] of [['Café', 'Cafe'], ['Colour', 'Color'], ['ice-cream', 'Ice cream'], ['Bus', 'Buses']]) {
    assert.equal(pairIssue(a!, b!), 'similar', a)
  }
  for (const [a, b] of [['Lemon', 'Lime'], ['Goat', 'Boat'], ['Sunrise', 'Sunset'], ['😀', '😎']]) {
    assert.equal(pairIssue(a!, b!), null, a)
  }
})

const ids = [1, 2, 3, 4, 5].map((n) => `00000000-0000-4000-8000-00000000000${n}`)
const [ADA, BOB, CAT, DAN] = ids as [string, string, string, string]
let db: PGlite

before(async () => {
  db = new PGlite()
  await db.exec(`
    create role authenticated; create role anon; create role service_role bypassrls; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema public, auth to authenticated, anon, service_role;
    alter default privileges in schema public grant all on tables to authenticated, anon;
    insert into auth.users values ${ids.map((id) => `('${id}')`).join(',')};
  `)
  const sql = ['014_shared_word_packs', '019_rude_words']
    .map((name) => readFileSync(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), 'utf8'))
    .join('\n')
  await db.exec(sql)
  await db.exec(sql) // safe to run twice
})

/** Call a function as a signed-in player, or as a guest (null). */
async function as<T>(uid: string | null, fn: string, ...args: unknown[]): Promise<T> {
  await db.exec(`set test.uid = '${uid ?? ''}'; set role ${uid ? 'authenticated' : 'anon'}`)
  try {
    const res = await db.query<{ r: T }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`)}) as r`, args)
    return res.rows[0]!.r
  } finally {
    await db.exec('reset role')
  }
}
const PAIRS = [
  { crew: 'Stapler', imposter: 'Hole punch', extra: 'dropped' },
  { crew: ' Desk ', imposter: 'Chair' },
  { crew: 'Shiitake', imposter: 'Truffle' },
]
const share = (uid: string | null, name = 'Office', pairs: unknown = PAIRS) =>
  as<string>(uid, 'share_word_pack', name, JSON.stringify(pairs))
type Pack = { name: string; pairs: unknown[]; mine: boolean } | null
const get = (uid: string | null, code: string) => as<Pack>(uid, 'get_shared_pack', code)

test('a shared pack gets a code that anyone can open, and only the owner can remove', async () => {
  const code = await share(ADA)
  assert.match(code, /^[BCDFGHJKLMNPQRSTVWXZ23456789]{8}$/)
  const guest = await get(null, code)
  assert.equal(guest!.mine, false)
  assert.deepEqual(guest!.pairs[0], { crew: 'Stapler', imposter: 'Hole punch' })
  assert.deepEqual(guest!.pairs[1], { crew: 'Desk', imposter: 'Chair' })
  assert.equal((await get(ADA, code))!.mine, true)
  assert.equal(await as(BOB, 'remove_shared_pack', code), false)
  await assert.rejects(as(null, 'remove_shared_pack', code), /permission denied/)
  assert.equal(await as(ADA, 'remove_shared_pack', code), true)
  assert.equal(await get(null, code), null)
})

test('bad packs are refused by the database itself', async () => {
  await assert.rejects(share(null), /permission denied/)
  await assert.rejects(share(ADA, ' '), /share:name/)
  await assert.rejects(share(ADA, 'x'.repeat(61)), /share:name/)
  await assert.rejects(share(ADA, 'Two', PAIRS.slice(0, 2)), /share:tooFew/)
  await assert.rejects(share(ADA, 'Object', { a: 1 }), /share:tooFew/)
  await assert.rejects(share(ADA, 'Numbers', [1, 2, 3]), /share:tooFew/)
  await assert.rejects(share(ADA, 'Same', [...PAIRS, { crew: 'A', imposter: 'a' }]), /share:tooFew/)
  await assert.rejects(share(ADA, 'Long', [...PAIRS, { crew: 'x'.repeat(41), imposter: 'a' }]), /share:tooFew/)
  await assert.rejects(share(ADA, 'Many', Array(201).fill(PAIRS[0])), /share:tooMany/)
  for (const word of [...BASE_BLOCK, ...STEMS, 'fucking', 'dicks']) {
    await assert.rejects(share(ADA, 'Rude', [...PAIRS, { crew: `Oh ${word.toUpperCase()}!`, imposter: 'a' }]), /share:rude/, word)
  }
  await assert.rejects(share(ADA, 'what a bastard'), /share:rude/)
  assert.ok(await share(ADA, 'Cono, peacock & Scunthorpe'))
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`)
    await assert.rejects(db.query('select * from shared_word_packs'), /permission denied/)
    await assert.rejects(db.query('select * from v_reported_packs'), /permission denied/)
    await db.exec('reset role')
  }
})

test('three signed-in reports hide a pack; guests, repeats and the owner do not count', async () => {
  const code = await share(ADA)
  const report = (uid: string | null) => as<boolean>(uid, 'report_shared_pack', code)
  for (const who of [null, null, null, null, ADA, BOB, BOB, BOB, CAT]) assert.equal(await report(who), true)
  assert.ok(await get(null, code), 'two people so far')
  await report(DAN)
  assert.equal(await get(null, code), null)
  assert.ok(await get(ADA, code), 'the owner still sees it')
  assert.equal(await as(BOB, 'report_shared_pack', 'NOSUCH22'), false)

  await db.exec('set role service_role')
  const { rows } = await db.query<Record<string, unknown>>('select * from v_reported_packs')
  assert.deepEqual([rows[0]!.code, Number(rows[0]!.signed_in_reports)], [code, 4])
  await db.exec('update shared_word_packs set hidden = false, reviewed = true')
  await db.exec('reset role')
  await report(ids[4]!)
  assert.ok(await get(null, code), 'a reviewed pack stays up')
})

test('twenty packs each at most', async () => {
  for (let i = 0; i < 20; i++) await share(BOB, `Pack ${i}`)
  await assert.rejects(share(BOB), /share:limit/)
})
