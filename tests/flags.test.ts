import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { FLAGS as PAGE_FLAGS, savedFlags } from '../src/lib/flags.ts'
import { joinAll, makeRoom, startWithWords } from './helpers/room-harness.ts'

const { FLAGS, handleStatus, isOff, offNow, refreshFlags } = await import('../server/src/flags.ts')

test('the server, the page, the database, the texts and the guide know the same switches', () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  const names = [...FLAGS].sort()
  assert.deepEqual([...PAGE_FLAGS].sort(), names)
  const seeded = /insert into public\.feature_flags \(name\) values([^;]*?)on conflict/.exec(read('supabase/migrations/022_feature_flags.sql'))![1]!
  assert.deepEqual([...seeded.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort(), names)
  assert.deepEqual([...read('docs/FLAGS.md').matchAll(/^\| `(\w+)`/gm)].map((m) => m[1]).sort(), names)
  for (const language of ['en', 'es', 'pt']) {
    assert.deepEqual(Object.keys(JSON.parse(read(`src/i18n/locales/${language}.json`)).status.flags).sort(), names)
  }
})

test('everything is on without settings, and only known names count', () => {
  assert.deepEqual(offNow({}), [])
  assert.deepEqual(offNow({ FLAGS_OFF: 'replays, friends,nonsense' }), ['friends', 'replays'])
  assert.deepEqual(savedFlags(null), [])
  assert.deepEqual(savedFlags('{broken'), [])
  assert.deepEqual(savedFlags('["effects","nonsense"]'), ['effects'])
})

test('the database is asked at most once a minute, and its last answer stands when it is down', async (t) => {
  const env = { SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'public', RELEASE: 'abc1234' }
  let answer: () => Response = () => Response.json(['friends'])
  const asked = t.mock.method(globalThis, 'fetch', async () => answer())
  const start = Date.now()
  await refreshFlags(env, start)
  await refreshFlags(env, start + 59_000)
  assert.equal(asked.mock.callCount(), 1)
  assert.equal(isOff(env, 'friends'), true)
  answer = () => new Response('', { status: 500 })
  await refreshFlags(env, start + 61_000)
  assert.equal(isOff(env, 'friends'), true)
  answer = () => {
    throw new Error('down')
  }
  await refreshFlags(env, start + 122_000)
  assert.equal(isOff(env, 'friends'), true)

  const status = await handleStatus(new Request('https://x.test/party/status'), env)
  assert.deepEqual(await status!.json(), { ok: true, release: 'abc1234', protocol: 1, off: ['friends'] })
  assert.equal(await handleStatus(new Request('https://x.test/statuses'), env), null)

  answer = () => Response.json([])
  await refreshFlags(env, start + 183_000)
  assert.equal(isOff(env, 'friends'), false)
})

test('with special modes off a round is a plain one, and the host keeps their settings', async () => {
  for (const off of [false, true]) {
    const room = makeRoom(off ? { FLAGS_OFF: 'special_modes' } : {})
    const conns = await joinAll(room, ['ada', 'bob', 'cat', 'dan', 'eve', 'fay'])
    Object.assign(room.state.gameSettings, { clueMutators: true, roleDetective: true, roleJester: true })
    await startWithWords(room, conns)
    room.clearClueScheduling()
    const special = room.state.mutator !== null || JSON.stringify(room.state).includes('"detective"')
    assert.equal(special, !off)
    assert.equal(room.state.gameSettings.clueMutators, true)
  }
})
