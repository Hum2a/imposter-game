import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

import { ERROR_AREAS } from '../server/src/error-report.ts'
import { TABLE_SIZES, TABLE_STEPS } from '../server/src/table-count.ts'
import { WORD_PACKS } from '../server/src/word-packs.ts'
import { SOURCES } from '../src/lib/funnel.ts'
import { factFromRow } from '../src/lib/player-record.ts'

const ADA = '00000000-0000-4000-8000-00000000000a'
const BOB = '00000000-0000-4000-8000-00000000000b'
const folder = new URL('../supabase/migrations/', import.meta.url)

let db: PGlite

// Every migration in order, on a database with Supabase's open default permissions.
before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    create role authenticated; create role service_role; create role anon;
    create schema auth; create schema extensions; create schema vault;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
    create table vault.decrypted_secrets (name text, decrypted_secret text);
    grant usage on schema public, auth to authenticated, anon;
    alter default privileges in schema public grant all on tables to authenticated, anon;
    alter default privileges in schema public grant execute on functions to authenticated, anon;
  `)
  for (const file of readdirSync(folder).sort()) {
    await db.exec(readFileSync(new URL(file, folder), 'utf8'))
  }
  await db.exec(`
    insert into web_profiles (id, display_name) values ('${ADA}', 'Ada'), ('${BOB}', 'Bob');
    insert into player_usage_events (user_id, event_type)
      values ('${ADA}', 'round_recorded'), ('${BOB}', 'round_recorded');
  `)
})

async function as(role: 'anon' | 'authenticated', uid: string, sql: string) {
  await db.exec(`set test.uid = '${uid}'; set role ${role}`)
  try {
    return (await db.query<Record<string, unknown>>(sql)).rows
  } finally {
    await db.exec('reset role')
  }
}

test('usage counts show a player their own rows only, and a visitor none', async () => {
  for (const view of ['v_player_usage_events_daily', 'v_player_usage_round_recorded_daily']) {
    const rows = await as('authenticated', ADA, `select user_id from ${view}`)
    assert.deepEqual(rows, [{ user_id: ADA }])
    await assert.rejects(as('anon', '', `select user_id from ${view}`), /permission denied/)
  }
})

test('visits are only ever counted, never read back or made up', async () => {
  await as('anon', '', `select count_step('visit', 'qr')`)
  await as('anon', '', `select count_step('visit', 'qr')`)
  await as('authenticated', ADA, `select count_step('finish', 'qr')`)
  await assert.rejects(as('anon', '', `select count_step('lighthouse', 'qr')`), /check constraint/)
  await assert.rejects(as('anon', '', `select count_step('visit', 'ABCD')`), /check constraint/)
  for (const role of ['anon', 'authenticated'] as const) {
    await assert.rejects(as(role, ADA, 'select * from funnel_daily'), /permission denied/)
    await assert.rejects(as(role, ADA, 'select * from v_funnel_weekly'), /permission denied/)
    await assert.rejects(as(role, ADA, `insert into funnel_daily (step, source) values ('visit', 'qr')`), /permission denied/)
  }
  const { rows } = await db.query<Record<string, unknown>>('select source, visits, finished, played_again, finished_per_100_visits from v_funnel_weekly')
  assert.deepEqual(rows, [{ source: 'qr', visits: 2, finished: 1, played_again: 0, finished_per_100_visits: 50 }])
  for (const source of SOURCES) await as('anon', '', `select count_step('return', '${source}')`)
})

test('tables are counted by place, size and pack, and a drop raises an alert', async () => {
  const count = (step: string, place = 'web', size = '3-4', pack = 'classic') =>
    as('anon', '', `select count_table_step('${step}', '${place}', '${size}', '${pack}')`)
  for (const step of TABLE_STEPS) for (const size of TABLE_SIZES) await count(step, 'discord', size)
  for (const pack of [...Object.keys(WORD_PACKS), 'own', 'any']) await count('start', 'web', '3-4', pack)
  await assert.rejects(count('dance'), /check constraint/)
  await assert.rejects(count('start', 'moon'), /check constraint/)
  await assert.rejects(count('start', 'web', '3-4', 'My Secret Word'), /check constraint/)
  for (const role of ['anon', 'authenticated'] as const) {
    for (const name of ['table_funnel_daily', 'v_table_funnel_weekly', 'v_table_drops', 'v_weekly_note']) {
      await assert.rejects(as(role, ADA, `select * from ${name}`), /permission denied/, name)
    }
  }
  await db.exec(`insert into table_funnel_daily (step, place, size, pack) select 'start', 'web', '10+', 'made-up-' || n from generate_series(1, 1000) n`)
  await count('start', 'web', '10+', 'one-more')
  const more = await db.query(`select 1 from table_funnel_daily where pack = 'one-more'`)
  assert.equal(more.rows.length, 0, 'made-up packs stop adding rows')

  await db.exec('delete from table_funnel_daily')
  const add = (daysAgo: number, step: string, total: number, size = step === 'seated' ? 'any' : '5-6') =>
    db.exec(`insert into table_funnel_daily values ((now() at time zone 'utc')::date - ${daysAgo}, '${step}', 'discord', '${size}', '${step === 'seated' ? 'any' : 'classic'}', ${total})`)
  for (const [step, before, now] of [['seated', 100, 50], ['start', 80, 40], ['clues', 78, 38], ['vote', 70, 20], ['finish', 65, 18], ['rematch', 40, 10]] as const) {
    await add(20, step, before)
    await add(2, step, now)
  }
  // 90% to 53% at the vote. Later steps have too few tables to say.
  assert.deepEqual((await as('anon', '', 'select funnel_alerts() as a')).map((r) => r.a), ['discord: fewer tables get from clues to vote'])
  await db.exec('delete from table_funnel_daily')
  assert.deepEqual(await as('anon', '', 'select funnel_alerts()'), [])
  assert.deepEqual((await db.query('select note from v_weekly_note')).rows, [{ note: 'Nobody filled a table last week.' }])
  const [{ d }] = (await db.query<{ d: number }>(`select (now() at time zone 'utc')::date - (date_trunc('week', now() at time zone 'utc')::date - 4) as d`)).rows as [{ d: number }]
  for (const [step, n] of [['seated', 10], ['start', 8], ['clues', 8], ['vote', 7], ['finish', 6], ['rematch', 3]] as const) await add(d, step, n)
  assert.deepEqual((await db.query<{ note: string }>('select note from v_weekly_note')).rows.map((r) => r.note), [
    '10 tables filled up, 8 started, 6 finished a round, 3 played again.',
    'discord: 80% of full tables start, 75% of those finish, 50% play again.',
    'Table size 5-6 finishes 75% of the time (8 tables).',
    'Pack "classic": 8 tables, 50% played again.',
  ])
})

test('a switch is off only while its row says so, and one left off for two weeks raises an alert', async () => {
  const off = async () => (await as('anon', '', 'select flags_off() as f'))[0]!.f
  assert.ok(Number((await as('anon', '', 'select database_bytes() as n'))[0].n) > 0, 'the Usage workflow can ask for the size')
  const alerts = async () => (await as('anon', '', 'select flag_alerts() as a')).map((r) => r.a)
  assert.deepEqual(await off(), [])
  await db.exec("update feature_flags set is_off = true, why = 'broken' where name in ('replays', 'friends')")
  assert.deepEqual(await off(), ['friends', 'replays'])
  assert.deepEqual(await alerts(), [])
  await db.exec("update feature_flags set changed_at = now() - interval '15 days' where name = 'replays'")
  assert.deepEqual(await alerts(), ['"replays" has been switched off for more than two weeks'])
  for (const role of ['anon', 'authenticated'] as const) {
    await assert.rejects(as(role, ADA, 'select * from feature_flags'), /permission denied/)
    await assert.rejects(as(role, ADA, 'update feature_flags set is_off = true'), /permission denied/)
  }
  await db.exec('update feature_flags set is_off = false')
  assert.deepEqual(await off(), [])
  assert.deepEqual(await alerts(), [])
})

test('errors are grouped by release, and a sudden rise raises an alert', async () => {
  const record = (side = 'client', area = 'screen', release = 'abc1234', text = 'Error: x') =>
    as('anon', '', `select record_error('${side}', '${area}', '${release}', '${text}', 'index.js:1:2')`)
  const alerts = async () => (await as('anon', '', 'select error_alerts() as a')).map((r) => r.a)
  for (const area of ERROR_AREAS) await record('client', area)
  await record()
  await record('client', 'screen', 'unknown')
  await assert.rejects(record('client', 'screen', 'Ada'), /check constraint/)
  await assert.rejects(record('client', 'screen', 'abc1234', 'x'.repeat(161)), /check constraint/)
  for (const role of ['anon', 'authenticated'] as const) {
    for (const name of ['error_daily', 'v_errors', 'v_error_spikes']) {
      await assert.rejects(as(role, ADA, `select * from ${name}`), /permission denied/, name)
    }
  }
  const { rows } = await db.query<{ total: number }>(`select total from v_errors where area = 'screen' and release = 'abc1234'`)
  assert.deepEqual(rows.map((r) => Number(r.total)), [2])
  assert.deepEqual(await alerts(), [])
  for (let i = 0; i < 5; i++) await record('server', 'message')
  assert.deepEqual(await alerts(), ['The game server is failing much more than usual'])
  await db.exec(`insert into error_daily values ((now() at time zone 'utc')::date - 1, 'server', 'message', 'abc1234', 'usual', '', 21)`)
  assert.deepEqual(await alerts(), [], 'three a day is usual, so five is not three times that')
  await db.exec(`insert into error_daily values ((now() at time zone 'utc')::date - 91, 'server', 'message', 'abc1234', 'old', '', 1)`)
  await record('server', 'timer')
  assert.equal((await db.query(`select 1 from error_daily where text = 'old'`)).rows.length, 0)
})

test('nobody can ask who is friends with, or has blocked, whom', async () => {
  for (const role of ['anon', 'authenticated'] as const) {
    for (const fn of ['friends_are_friends', 'friends_is_blocked_either_way']) {
      await assert.rejects(as(role, ADA, `select ${fn}('${ADA}', '${BOB}')`), /permission denied/)
    }
  }
})

test('friend requests and blocks still work', async () => {
  const [sent] = await as('authenticated', ADA, `select send_friend_request('${BOB}') as r`)
  assert.equal(sent!.r, 'pending')
  const [answer] = await as('authenticated', BOB, `select respond_friend_request('${ADA}', true) as r`)
  assert.equal(answer!.r, 'accepted')
  assert.equal((await as('authenticated', ADA, 'select user_id from list_friends()')).length, 1)
  await as('authenticated', BOB, `select block_user('${ADA}')`)
  assert.equal((await as('authenticated', ADA, 'select user_id from list_friends()')).length, 0)
  await assert.rejects(
    as('authenticated', ADA, `select send_friend_request('${BOB}')`),
    /FRIENDS_UNAVAILABLE/
  )
})

test('every table has row level security on', async () => {
  const { rows } = await db.query(
    `select relname from pg_class where relnamespace = 'public'::regnamespace
     and relkind = 'r' and not relrowsecurity`
  )
  assert.deepEqual(rows, [])
})

test('the friends tables cannot be read or written directly', async () => {
  for (const role of ['anon', 'authenticated'] as const) {
    for (const table of ['friend_requests', 'friendships', 'blocks', 'lobby_invites', 'presence']) {
      await assert.rejects(as(role, ADA, `select * from ${table}`), /permission denied/, table)
      await assert.rejects(as(role, ADA, `delete from ${table}`), /permission denied/, table)
    }
  }
})

test('friends see a name, a face, online and an open table, and strangers see nothing', async () => {
  const CAT = '00000000-0000-4000-8000-00000000000c'
  const DOT = '00000000-0000-4000-8000-00000000000d'
  const EVE = '00000000-0000-4000-8000-00000000000e'
  await db.exec(`insert into web_profiles (id, display_name) values ('${CAT}', 'Cat'), ('${DOT}', 'Dot'), ('${EVE}', 'Eve')`)
  const call = (uid: string, sql: string) => as('authenticated', uid, sql)

  await call(CAT, `select send_friend_request('${DOT}')`)
  await assert.rejects(call(CAT, `select send_lobby_invite('${DOT}', 'ABC234')`), /FRIENDS_NOT_FRIENDS/)
  // Asking somebody who already asked you is a yes.
  assert.deepEqual(await call(DOT, `select send_friend_request('${CAT}') as r`), [{ r: 'accepted' }])

  await call(DOT, `select heartbeat_presence('s:20314', 'ABC234', true)`)
  assert.deepEqual(await call(CAT, 'select * from list_friends()'), [
    { user_id: DOT, display_name: 'Dot', avatar: 's:20314', online: true, current_lobby_code: 'ABC234' },
  ])
  await call(DOT, `select heartbeat_presence('s:20314', 'ABC234', false)`)
  assert.equal((await call(CAT, 'select * from list_friends()'))[0]!.current_lobby_code, null)

  await call(DOT, `select send_lobby_invite('${CAT}', 'ABC234')`)
  assert.equal((await call(CAT, 'select * from list_lobby_invites()')).length, 1)
  for (const list of ['list_friends', 'list_friend_requests', 'list_lobby_invites', 'list_blocks']) {
    assert.deepEqual(await call(EVE, `select * from ${list}()`), [], list)
  }

  // A declined request looks like one nobody has answered, except it leaves the list.
  await call(EVE, `select send_friend_request('${CAT}')`)
  await call(CAT, `select respond_friend_request('${EVE}', false)`)
  assert.deepEqual(await call(EVE, 'select * from list_friend_requests()'), [])

  await call(CAT, `select block_user('${DOT}')`)
  assert.deepEqual(await call(CAT, 'select * from list_lobby_invites()'), [], 'a block clears invites')
  assert.deepEqual(await call(DOT, `select * from find_friend_candidate('Cat')`), [])
  assert.deepEqual(await call(DOT, 'select * from list_blocks()'), [], 'the blocked person is not told')
})

test('a record is private until shared, and says only what it should', async () => {
  const FAY = '00000000-0000-4000-8000-00000000000f'
  const rows = [
    `('${FAY}', 1, 'crew', false, 'p2', false, 'p2', 'Bob & Cat', 'Bob', 5, 'caught_imposter', true, 'food', 'SECRET-ROOM', now() - interval '3 hours')`,
    `('${FAY}', 2, 'crew', false, 'p3', false, 'p2', 'Bob & Cat', 'Cat', 5, 'caught_imposter', false, 'food', 'SECRET-ROOM', now() - interval '2 hours')`,
    `('${FAY}', 3, 'imposter', false, '__SKIP__', true, 'p2', 'Bob', null, 4, 'wrong_accusation', false, null, 'SECRET-ROOM', now() - interval '1 hour')`,
    `('${FAY}', 4, 'none', true, null, null, null, null, null, 4, null, false, null, 'SECRET-ROOM', now())`,
  ]
  await db.exec(`
    insert into web_profiles (id, display_name) values ('${FAY}', 'Fay');
    insert into player_rounds (user_id, round_index, winner, was_imposter, voted_for, vote_was_skip, imposter_player_id,
      imposter_display_name, voted_target_name, player_count, reveal_reason, was_host, word_pack_id, party_room_id, created_at)
    values ${rows.join(',')}`)
  const call = async (uid: string, sql: string) => (await as('authenticated', uid, `select ${sql} as r`))[0]!.r
  const look = async (id: unknown) => (await as('anon', '', `select get_shared_profile('${String(id)}') as r`))[0]!.r

  assert.equal(await call(FAY, `my_shared_profile('')`), null, 'asking does not share')
  const link = await call(FAY, `set_profile_shared(true, 's:1')`)
  assert.equal(await call(FAY, `set_profile_shared(true, 's:1')`), link, 'the link stays the same')
  assert.equal(await call(FAY, `my_shared_profile('s:2')`), link)

  const shared = await look(link)
  const saved = (await db.query(`select * from player_rounds where user_id = '${FAY}' order by created_at`)).rows
  assert.deepEqual(shared, { name: 'Fay', avatar: 's:2', rounds: saved.map((r) => factFromRow(r as never)) })
  for (const secret of [FAY, 'SECRET-ROOM', 'Bob', 'Cat', 'p2']) assert.ok(!JSON.stringify(shared).includes(secret), secret)

  // Nobody can list the links, or share on somebody else's behalf.
  await assert.rejects(as('authenticated', ADA, 'select * from shared_profiles'), /permission denied/)
  await assert.rejects(as('anon', '', `select set_profile_shared(true, '')`), /permission denied/)
  assert.equal(await look(ADA), null)

  assert.equal(await call(FAY, `set_profile_shared(false, '')`), null)
  assert.equal(await look(link), null, 'the old link is dead')
  assert.notEqual(await call(FAY, `set_profile_shared(true, '')`), link, 'and stays dead')
})
