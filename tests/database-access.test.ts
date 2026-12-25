import assert from 'node:assert/strict'
import { before, beforeEach, test } from 'node:test'
import type { PGlite } from '@electric-sql/pglite'
import { actAs, makeDatabase } from './helpers/database.ts'

const ADA = '00000000-0000-4000-8000-00000000000a'
const BOB = '00000000-0000-4000-8000-00000000000b'

type Table = {
  /** What a signed-in player may do with their own rows. Missing: nobody but the functions gets in. */
  own?: string
  /** One row that belongs to `me`. Missing: the table says nothing about anybody. */
  row?: (me: string, other: string) => string
}
const text = (cols: string, rest: string) => (me: string) => `(${cols}) values ('${me}', ${rest})`
const pair = (cols: string, rest = '') => (me: string, other: string) => `(${cols}) values ('${me}', '${other}'${rest})`

/** Every table there is. A new one fails here until somebody decided who may do what (docs/DATA.md). */
const TABLES: Record<string, Table> = {
  web_profiles: { own: 'select insert update', row: text('id, display_name', `'Name'`) },
  player_rounds: { own: 'select insert', row: text('user_id, round_index, winner, was_imposter', `1, 'crew', false`) },
  // Written only by the database itself, or a player could make up their totals.
  player_stats: { own: 'select', row: (me) => `(user_id) values ('${me}')` },
  saved_word_lists: { own: 'select insert update delete', row: text('user_id, name', `'Mine'`) },
  player_usage_events: { own: 'select insert', row: text('user_id, event_type', `'x'`) },
  daily_results: { own: 'select insert', row: text('user_id, puzzle_date, score', `(now() at time zone 'utc')::date, 3`) },
  friend_requests: { row: pair('from_user, to_user') },
  friendships: { row: (me, other) => pair('user_a, user_b')(me < other ? me : other, me < other ? other : me) },
  blocks: { row: pair('blocker, blocked') },
  lobby_invites: { row: pair('from_user, to_user, lobby_code', `, 'ABCD'`) },
  presence: { row: text('user_id, avatar', `'s:1'`) },
  shared_profiles: { row: (me) => `(user_id) values ('${me}')` },
  shared_word_packs: { row: (me) => `(code, owner, name, pairs) values ('${me.slice(-3)}', '${me}', 'Pack', '[]')` },
  shared_pack_reports: { row: (me, other) => `(code, reporter) values ('${other.slice(-3)}', '${me}')` },
  pair_feedback: {},
  pair_feedback_receipts: {},
  funnel_daily: {},
  table_funnel_daily: {},
  error_daily: {},
  speed_daily: {},
  feature_flags: {},
}

/** Who may call what. Everything else is refused. */
const FUNCTIONS = {
  anyone: `count_speed count_step count_table_step database_bytes error_alerts flag_alerts flags_off funnel_alerts get_shared_pack
    get_shared_profile has_rude_word record_error record_pair_feedback report_shared_pack speed_alerts tidy_alerts`,
  signedIn: `block_user delete_my_account export_my_data find_friend_candidate heartbeat_presence list_blocks list_friend_requests
    list_friends list_lobby_invites my_shared_profile record_verified_round remove_friend remove_shared_pack respond_friend_request
    send_friend_request send_lobby_invite set_profile_shared share_word_pack unblock_user`,
  nobody: `apply_player_round_stats apply_verified_round_stats feature_flags_stamp forget_player friends_are_friends
    friends_is_blocked_either_way friends_require_account tidy_up`,
}

let db: PGlite
let as: ReturnType<typeof actAs>
before(async () => {
  db = await makeDatabase()
  as = actAs(db)
})

beforeEach(async () => {
  await db.exec(`reset role; truncate ${Object.keys(TABLES).map((t) => `public.${t}`).join(', ')}, auth.users cascade;
    insert into auth.users (id, email) values ('${ADA}', 'ada@example.com'), ('${BOB}', 'bob@example.com')`)
  // Packs first: a report points at one.
  for (const [me, other] of [[ADA, BOB], [BOB, ADA]] as const) await db.exec(`insert into shared_word_packs ${TABLES.shared_word_packs!.row!(me, other)}`)
  for (const [name, { row }] of Object.entries(TABLES)) {
    if (!row || name === 'shared_word_packs') continue
    for (const [me, other] of [[ADA, BOB], [BOB, ADA]] as const) await db.exec(`insert into ${name} ${row(me, other)} on conflict do nothing`)
  }
})

const names = async (sql: string) => (await db.query<{ n: string }>(sql)).rows.map((r) => r.n)

test('every table and function has been decided on', async () => {
  assert.deepEqual(await names(`select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`), Object.keys(TABLES).sort())
  const real = await names(`select distinct p.proname as n from pg_proc p left join pg_depend d on d.objid = p.oid and d.deptype = 'e' where p.pronamespace = 'public'::regnamespace and d.objid is null order by 1`)
  assert.deepEqual(real, Object.values(FUNCTIONS).join(' ').split(/\s+/).sort())
})

test('only the right people may call each function', async () => {
  for (const [who, list] of Object.entries(FUNCTIONS)) {
    for (const name of list.split(/\s+/)) {
      const { rows } = await db.query<{ anon: boolean; signed: boolean }>(
        `select has_function_privilege('anon', oid, 'execute') as anon, has_function_privilege('authenticated', oid, 'execute') as signed
         from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [name])
      for (const row of rows) assert.deepEqual(row, { anon: who === 'anyone', signed: who !== 'nobody' }, name)
    }
  }
})

for (const [name, { own, row }] of Object.entries(TABLES)) {
  test(`${name}: ${own ? `players may ${own.replaceAll(' ', ', ')} their own rows` : 'closed'}`, async () => {
    const mine = row?.(ADA, BOB)
    const { rows: columns } = await db.query<{ n: string }>(`select column_name as n from information_schema.columns where table_schema = 'public' and table_name = '${name}' order by ordinal_position`)
    const first = columns[0]!.n
    const idColumn = columns.find((c) => c.n === 'user_id')?.n ?? 'id'
    const total = async () => Number((await db.query<{ n: number }>(`select count(*) as n from ${name}`)).rows[0]!.n)
    const before = await total()

    if (!own) {
      for (const role of ['anon', 'authenticated'] as const) {
        for (const sql of [`select * from ${name}`, `delete from ${name}`, `update ${name} set ${first} = ${first}`, `insert into ${name} ${mine ?? 'default values'}`]) {
          await assert.rejects(as(role, ADA, sql), /permission denied/, `${role}: ${sql}`)
        }
      }
    } else {
      const may = (what: string) => own.split(' ').includes(what)
      const touched = async (role: 'anon' | 'authenticated', sql: string) => (await as(role, role === 'anon' ? '' : ADA, `${sql} returning 1`)).length
      assert.deepEqual((await as('authenticated', ADA, `select ${idColumn} as id from ${name}`)).map((r) => r.id), [ADA])
      assert.deepEqual(await as('anon', '', `select * from ${name}`), [])
      // With no rule for it, a change finds no rows. The other player's rows are never found either.
      assert.equal(await touched('authenticated', `update ${name} set ${first} = ${first}`), may('update') ? 1 : 0)
      assert.equal(await touched('anon', `update ${name} set ${first} = ${first}`), 0)
      assert.equal(await touched('anon', `delete from ${name}`), 0)
      if (may('update')) await assert.rejects(as('authenticated', ADA, `update ${name} set ${idColumn} = '${BOB}'`), /row-level security|duplicate key/)
      assert.equal(await touched('authenticated', `delete from ${name}`), may('delete') ? 1 : 0)
      await db.exec(`delete from ${name}`)
      await assert.rejects(as('authenticated', ADA, `insert into ${name} ${row!(BOB, ADA)}`), /row-level security/)
      await assert.rejects(as('anon', '', `insert into ${name} ${mine}`), /row-level security/)
      if (may('insert')) await as('authenticated', ADA, `insert into ${name} ${mine}`)
      else await assert.rejects(as('authenticated', ADA, `insert into ${name} ${mine}`), /row-level security/)
      assert.equal(await total(), may('insert') ? 1 : 0)
    }
    // The dashboard and backups see everything.
    if (!own) assert.equal((await as('service_role', '', `select * from ${name}`)).length, before)
  })
}

test('views show players their own days, and the rest only the dashboard', async () => {
  const own = ['v_player_usage_events_daily', 'v_player_usage_round_recorded_daily']
  for (const name of await names(`select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm')`)) {
    await assert.rejects(as('anon', '', `select * from ${name}`), /permission denied/, name)
    if (own.includes(name)) assert.ok((await as('authenticated', ADA, `select user_id from ${name}`)).every((r) => r.user_id === ADA))
    else await assert.rejects(as('authenticated', ADA, `select * from ${name}`), /permission denied/, name)
  }
})

const everything = async () => {
  let all = ''
  for (const name of [...Object.keys(TABLES), 'auth.users', 'auth.sessions']) all += JSON.stringify((await db.query(`select * from ${name}`)).rows)
  return all
}

test('people get everything we keep about them, and nothing about others but a name', async () => {
  const [{ d }] = (await as('authenticated', ADA, 'select export_my_data() as d')) as [{ d: Record<string, unknown> }]
  assert.ok(!JSON.stringify(d).includes(BOB))
  for (const [key, value] of Object.entries(d)) assert.ok(value !== null && (!Array.isArray(value) || value.length > 0), `${key} is empty`)
  // One entry per table with rows about people, and the account itself.
  assert.equal(Object.keys(d).length, Object.values(TABLES).filter((t) => t.row).length + 1)
  await assert.rejects(as('anon', '', 'select export_my_data()'), /permission denied/)
  await assert.rejects(as('authenticated', '', 'select export_my_data()'), /DATA_SIGN_IN_REQUIRED/)
})

test('deleting an account leaves no trace, and the others keep their results', async () => {
  await db.exec(`insert into player_rounds (user_id, round_index, winner, was_imposter, voted_for, voted_target_name, imposter_player_id, imposter_display_name)
    values ('${BOB}', 2, 'crew', false, '${ADA}', 'Ada Lovelace', '${ADA}', 'Ada Lovelace')`)
  for (const [name, { row }] of Object.entries(TABLES)) if (row) assert.ok(JSON.stringify((await db.query(`select * from ${name}`)).rows).includes(ADA), `${name} has nothing to delete`)
  await assert.rejects(as('anon', '', 'select delete_my_account()'), /permission denied/)
  await assert.rejects(as('authenticated', '', 'select delete_my_account()'), /DATA_SIGN_IN_REQUIRED/)
  await assert.rejects(as('authenticated', BOB, `select forget_player('${ADA}')`), /permission denied/)

  await as('authenticated', ADA, 'select delete_my_account()')
  const left = await everything()
  for (const trace of [ADA, 'Ada Lovelace', 'ada@example.com']) assert.ok(!left.includes(trace), trace)
  assert.ok(left.includes('bob@example.com'))
  const { rows } = await db.query(`select voted_for = imposter_player_id as right from player_rounds where round_index = 2`)
  assert.deepEqual(rows, [{ right: true }])
})

test('old data goes by itself, and it is noticed when that stops', async () => {
  const alerts = async () => (await as('anon', '', 'select tidy_alerts() as a')).map((r) => r.a)
  const count = async (name: string) => Number((await db.query<{ n: number }>(`select count(*) as n from ${name}`)).rows[0]!.n)
  assert.deepEqual(await alerts(), [])
  await db.exec(`
    update player_usage_events set created_at = now() - interval '94 days' where user_id = '${ADA}';
    update presence set last_seen_at = now() - interval '34 days' where user_id = '${ADA}';
    update lobby_invites set expires_at = now() - interval '5 days' where from_user = '${ADA}';
    update friend_requests set created_at = now() - interval '91 days' where from_user = '${ADA}';
    update shared_pack_reports set created_at = now() - interval '2 years' where reporter = '${ADA}'`)
  assert.deepEqual(await alerts(), ['Old data is not being deleted any more'])
  await db.exec('select tidy_up()')
  assert.deepEqual(await alerts(), [])
  for (const name of ['player_usage_events', 'presence', 'lobby_invites', 'friend_requests', 'shared_pack_reports']) assert.equal(await count(name), 1, name)

  // Online guests after a year without playing. Accounts with a way back in stay.
  await db.exec(`update auth.users set created_at = now() - interval '3 years', last_sign_in_at = now() - interval '2 years';
    update player_rounds set created_at = now() - interval '2 years'; update auth.users set is_anonymous = true where id = '${ADA}'`)
  await db.exec(`insert into auth.sessions (user_id, updated_at) values ('${ADA}', now() - interval '2 months')`)
  await db.exec('select tidy_up()')
  assert.equal(await count('auth.users'), 2, 'still in use')
  await db.exec(`update auth.sessions set updated_at = now() - interval '13 months'; select tidy_up()`)
  assert.deepEqual((await db.query('select id from auth.users')).rows, [{ id: BOB }])
  assert.ok(!(await everything()).includes(ADA))
})
