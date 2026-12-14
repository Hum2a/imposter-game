import assert from 'node:assert/strict'
import { test } from 'node:test'
import { verifyPartyJoinJwt } from '../server/src/join-jwt.ts'

const SECRET = 'test-only-secret'

function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

async function sign(payload: Record<string, unknown>, secret = SECRET): Promise<string> {
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const body = base64Url(new TextEncoder().encode(JSON.stringify(payload)))
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${body}`))
  return `${header}.${body}.${base64Url(new Uint8Array(sig))}`
}

const nowSec = () => Math.floor(Date.now() / 1000)

test('valid token for the expected user verifies', async () => {
  const token = await sign({ sub: 'ada', exp: nowSec() + 600 })
  assert.equal(await verifyPartyJoinJwt(token, SECRET, 'ada'), true)
})

test('expired token is rejected', async () => {
  const token = await sign({ sub: 'ada', exp: nowSec() - 10 })
  assert.equal(await verifyPartyJoinJwt(token, SECRET, 'ada'), false)
})

test('token signed with the wrong secret is rejected', async () => {
  const token = await sign({ sub: 'ada', exp: nowSec() + 600 }, 'some-other-secret')
  assert.equal(await verifyPartyJoinJwt(token, SECRET, 'ada'), false)
})

test('tampered payload is rejected', async () => {
  const token = await sign({ sub: 'ada', exp: nowSec() + 600 })
  const [h, , sig] = token.split('.')
  const forgedBody = base64Url(
    new TextEncoder().encode(JSON.stringify({ sub: 'mallory', exp: nowSec() + 600 }))
  )
  assert.equal(await verifyPartyJoinJwt(`${h}.${forgedBody}.${sig}`, SECRET, 'mallory'), false)
})

test('token for a different userId is rejected', async () => {
  const token = await sign({ sub: 'ada', exp: nowSec() + 600 })
  assert.equal(await verifyPartyJoinJwt(token, SECRET, 'grace'), false)
})

test('missing sub or exp is rejected', async () => {
  assert.equal(await verifyPartyJoinJwt(await sign({ exp: nowSec() + 600 }), SECRET, 'ada'), false)
  assert.equal(await verifyPartyJoinJwt(await sign({ sub: 'ada' }), SECRET, 'ada'), false)
  assert.equal(
    await verifyPartyJoinJwt(await sign({ sub: 'ada', exp: 'soon' }), SECRET, 'ada'),
    false
  )
})

test('malformed tokens are rejected, never throw', async () => {
  for (const bad of ['', 'abc', 'a.b', 'a.b.c.d', '..', '!.!.!', 'a..c']) {
    assert.equal(await verifyPartyJoinJwt(bad, SECRET, 'ada'), false, `token: ${bad}`)
  }
})
