import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connect, join, makeRoom, send, type Room } from './helpers/room-harness.ts'
import { checkJoinPass } from '../server/src/join-jwt.ts'
import { PASS_LIFE_S, writeJoinPass } from '../workers/party-jwt.ts'

const KEY = 'test-only-key'
const ROOM = 'i-12345-gc-1-2'
const ada = { userId: 'ada', room: ROOM }
const base64Url = (text: string) => Buffer.from(text).toString('base64url')

/** Any pass at all, properly signed: what somebody could build if the server were careless. */
async function sign(body: Record<string, unknown>, head: Record<string, unknown> = { alg: 'HS256' }, key = KEY) {
  const signed = `${base64Url(JSON.stringify(head))}.${base64Url(JSON.stringify(body))}`
  const hmac = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return `${signed}.${Buffer.from(await crypto.subtle.sign('HMAC', hmac, new TextEncoder().encode(signed))).toString('base64url')}`
}
const now = () => Math.floor(Date.now() / 1000)
const good = () => ({ sub: 'ada', aud: 'imposter-party', room: ROOM, iat: now(), exp: now() + 120, jti: 'one' })

test('a pass from the sign-in worker is good for that person at that table', async () => {
  const pass = await writeJoinPass('ada', ROOM, KEY)
  assert.ok(await checkJoinPass(pass, [KEY], ada))
  assert.equal(await checkJoinPass(pass, [KEY], { userId: 'bob', room: ROOM }), null)
  assert.equal(await checkJoinPass(pass, [KEY], { userId: 'ada', room: 'i-another' }), null)
  assert.equal(await checkJoinPass(pass, ['some-other-key'], ada), null)
})

test('a pass that is changed, unsigned, for somebody else or missing something is refused', async () => {
  assert.ok(await checkJoinPass(await sign(good()), [KEY], ada), 'the untouched one is fine')
  for (const key of Object.keys(good())) {
    const body: Record<string, unknown> = good()
    delete body[key]
    assert.equal(await checkJoinPass(await sign(body), [KEY], ada), null, `without ${key}`)
  }
  assert.equal(await checkJoinPass(await sign({ ...good(), aud: 'another-service' }), [KEY], ada), null)
  assert.equal(await checkJoinPass(await sign(good(), { alg: 'none' }), [KEY], ada), null)
  const [head, , signature] = (await sign({ ...good(), sub: 'bob' })).split('.')
  const swapped = base64Url(JSON.stringify(good()))
  for (const pass of [`${head}.${swapped}.${signature}`, `${head}.${swapped}.`, `${head}.${swapped}`, 'a.b.c', '...', '', `${await sign(good())}.x`]) {
    assert.equal(await checkJoinPass(pass, [KEY], ada), null, pass.slice(0, 40))
  }
})

test('it lasts two minutes, with half a minute for clocks that disagree', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  assert.equal(PASS_LIFE_S, 120)
  const pass = await writeJoinPass('ada', ROOM, KEY)
  t.mock.timers.tick(149_000)
  assert.ok(await checkJoinPass(pass, [KEY], ada))
  t.mock.timers.tick(2_000)
  assert.equal(await checkJoinPass(pass, [KEY], ada), null)
  assert.ok(await checkJoinPass(await sign({ ...good(), iat: now() + 25 }), [KEY], ada), 'written by a clock 25 s ahead')
  assert.equal(await checkJoinPass(await sign({ ...good(), iat: now() + 40 }), [KEY], ada), null)
})

function discordTable(env: Record<string, string> = {}): Room {
  const room = makeRoom({ JOIN_JWT_REQUIRED: 'true', JOIN_JWT_SECRET: KEY, ...env })
  room.name = ROOM
  return room
}
async function sits(room: Room, partyJwt: string | undefined, userId = 'ada') {
  const conn = connect(room)
  await send(room, conn, { type: 'JOIN', userId, name: userId, partyJwt })
  return { conn, code: conn.sent.map((m) => JSON.parse(m) as { type?: string; code?: string }).find((m) => m.type === 'ERROR')?.code ?? 'seated' }
}

test('a pass works once', async () => {
  const room = discordTable()
  const pass = await writeJoinPass('ada', ROOM, KEY)
  assert.equal((await sits(room, undefined)).code, 'JOIN_PARTY_JWT_REQUIRED')
  assert.equal((await sits(room, pass)).code, 'seated')
  assert.equal((await sits(room, pass)).code, 'JOIN_PARTY_JWT_INVALID')
  assert.equal((await sits(room, await writeJoinPass('ada', ROOM, KEY))).code, 'seated', 'coming back asks for a new one')
})

test('changing the key: nobody is turned away at any step', async () => {
  const oldPass = () => writeJoinPass('ada', ROOM, 'old')
  const newPass = () => writeJoinPass('ada', ROOM, 'new')
  const seats = async (env: Record<string, string>, pass: string) => (await sits(discordTable(env), pass)).code
  // 1. The game server takes both. The sign-in worker still writes with the old one.
  const both = { JOIN_JWT_SECRET: 'new', JOIN_JWT_SECRET_OLD: 'old' }
  assert.equal(await seats(both, await oldPass()), 'seated')
  // 2. The sign-in worker changes over.
  assert.equal(await seats(both, await newPass()), 'seated')
  // 3. The old one goes.
  assert.equal(await seats({ JOIN_JWT_SECRET: 'new' }, await newPass()), 'seated')
  assert.equal(await seats({ JOIN_JWT_SECRET: 'new' }, await oldPass()), 'JOIN_PARTY_JWT_INVALID')
})

test('guests on the web still get in when Discord tables ask for a pass', async () => {
  for (const env of [{ JOIN_JWT_REQUIRED: 'true' }, { JOIN_VERIFY: 'true' }] as Record<string, string>[]) {
    const room = makeRoom(env)
    room.name = 'lobby-ABCD'
    await join(room, 'guest')
    assert.deepEqual(Object.keys(room.state.players), ['guest'])
  }
})
