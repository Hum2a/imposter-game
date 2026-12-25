import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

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
