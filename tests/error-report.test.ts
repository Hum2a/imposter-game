import assert from 'node:assert/strict'
import { register } from 'node:module'
import { test } from 'node:test'

import { describe, scrub, spotOf } from '../server/src/error-report.ts'
import { reportError } from '../src/lib/report-error.ts'
import { connect, join, makeRoom, send, type Room } from './helpers/room-harness.ts'

register('./helpers/partyserver-stub-loader.mjs', import.meta.url)
const { handleErrors } = await import('../server/src/errors.ts')

test('nothing a person wrote survives in an error message', () => {
  const secrets = [
    `Unexpected token 'pineapple' in JSON`,
    `Unexpected token p, "pineapple" is not valid JSON`,
    `Unexpected token p, "pineapple... is not valid JSON`,
    `Failed to fetch https://site.test/play?room=PINEAPPLE&name=pineapple`,
    `wss://host/parties/main/lobby-PINEAPPLE closed`,
    `bad code PINEAPPLE`,
    `no user pineapple@example.com`,
    `Couldn't find “pineapple” here`,
    `user 00000000-0000-4000-8000-00000000000a`,
    `token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0`,
    `Discord id 123456789012345678`,
    `name: Zoë 李雷`,
    'template `pineapple` broke',
  ]
  for (const secret of secrets) {
    assert.doesNotMatch(scrub(secret), /pineapple|example\.com|4000|eyJ|\d{4}|ë|李/i, secret)
  }
  assert.equal(scrub(`Cannot read properties of undefined (reading 'filter')`), `Cannot read properties of undefined (reading 'filter')`)
  assert.equal(scrub(`Can't access lexical declaration before initialization`), `Can't access lexical declaration before initialization`)
  assert.ok(scrub('a '.repeat(5_000)).length <= 160)
})

test('thrown things that are not errors say only what kind they are', () => {
  assert.deepEqual(describe('my secret word'), { text: 'not an error: string', spot: '' })
  assert.deepEqual(describe({ name: 'Ada' }), { text: 'not an error: object', spot: '' })
  const odd = new Error('x')
  odd.name = 'Ada Lovelace'
  assert.equal(describe(odd).text, 'Error: x')
})

test('the spot is a file and line, without address or build hash', () => {
  assert.equal(spotOf('TypeError: x\n    at Ee (https://imposter-game.site/assets/index-B4k_9xYz.js:12:3456)'), 'index.js:12:3456')
  assert.equal(spotOf('Ee@https://imposter-game.site/assets/Lobby-aaaaaaaa.js?room=ABCD:1:20'), 'Lobby.js:1:20')
  assert.equal(spotOf('nothing useful'), '')
})

test('a browser tells each problem once, five at most, and none if it asks not to be tracked', () => {
  const sent: string[] = []
  const post = (url: string, body: string) => void sent.push(`${url} ${body}`)
  const set = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true })
  set('window', { location: { hostname: '123.discordsays.com' } })
  set('navigator', { doNotTrack: '1' })
  reportError('screen', new Error('one'), post)
  assert.equal(sent.length, 0)
  set('navigator', {})
  const same = new Error('one')
  reportError('screen', same, post)
  reportError('screen', same, post)
  assert.equal(sent.length, 1)
  assert.match(sent[0]!, /^\/party\/errors \{"area":"screen","text":"Error: one"/)
  for (let i = 0; i < 9; i++) reportError('script', new Error('x'.repeat(i + 1)), post)
  assert.equal(sent.length, 5)
})

const ENV = { SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'public', RELEASE: 'abc1234' }

test('the server cleans a report again and passes it on', async (t) => {
  const saved: Record<string, unknown>[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    saved.push(JSON.parse(init.body as string))
    return new Response('')
  })
  const post = async (body: string, path = '/errors') =>
    (await handleErrors(new Request(`https://x.test${path}`, { method: 'POST', body }), ENV))?.status
  assert.equal(await post(JSON.stringify({ area: 'screen', text: 'Error: "Ada" broke', spot: 'index.js:1:2', release: 'abc1234' }), '/party/errors'), 204)
  assert.deepEqual(saved, [{ p_side: 'client', p_area: 'screen', p_release: 'abc1234', p_text: 'Error: <text> broke', p_spot: 'index.js:1:2' }])
  await post(JSON.stringify({ area: 'screen', text: 'x', spot: 'Ada was here', release: 'Ada' }))
  assert.deepEqual([saved[1]!.p_spot, saved[1]!.p_release], ['', 'unknown'])
  for (const bad of ['', 'null', '[]', '{"area":"kitchen","text":"x"}', '{"area":"screen"}', 'x'.repeat(3_000)]) assert.equal(await post(bad), 400, bad.slice(0, 20))
  assert.equal(saved.length, 2)
  assert.equal(await handleErrors(new Request('https://x.test/tables'), ENV), null)
})

test('a message or a timer that breaks is reported, and the room plays on', async (t) => {
  const logged: string[] = []
  t.mock.method(console, 'error', (line: string) => logged.push(line))
  t.mock.method(globalThis, 'fetch', async () => new Response(''))
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const room: Room = makeRoom(ENV)
  const ada = await join(room, 'ada')
  await join(room, 'bob')
  const conn = connect(room)
  for (const junk of ['not json', 'null', '7', '"JOIN"']) await room.onMessage(conn, junk)
  assert.equal(logged.length, 0, 'junk is ignored, not reported')

  room.setReady = () => {
    throw new TypeError(`"Ada" is not ready`)
  }
  await send(room, ada, { type: 'SET_READY', ready: true })
  assert.equal(logged.length, 1)
  assert.deepEqual({ ...JSON.parse(logged[0]!), spot: '' }, { event: 'server_error', level: 'error', table: room.log.trace, side: 'server', area: 'message', release: 'abc1234', text: 'TypeError: <text> is not ready', spot: '' })
  room.later(() => {
    throw new Error('late')
  }, 5)
  t.mock.timers.tick(5)
  assert.equal(JSON.parse(logged[1]!).area, 'timer')
  await send(room, ada, { type: 'SET_INVITE_PREVIEW', on: false })
  assert.equal(room.state.invitePreview, false)
})
