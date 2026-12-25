import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { connect, makeRoom, send } from './helpers/room-harness.ts'
import { AUTH_OPTIONS } from '../src/lib/auth-options.ts'
import { checkJoinPass } from '../server/src/join-jwt.ts'

const { default: worker } = (await import('../workers/discord-oauth-token.ts')) as { default: { fetch(r: Request, env: Record<string, string>): Promise<Response> } }

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

// --- The sign-in worker

const APP = '111222333'
const GAME = `https://${APP}.discordsays.com`
const ENV = { DISCORD_CLIENT_ID: APP, DISCORD_CLIENT_SECRET: 'hush', PARTYKIT_JWT_SECRET: 'pass-key' }

const ask = (path: string, body: unknown, origin: string | null = GAME, method = 'POST') =>
  worker.fetch(
    new Request(`https://signin.example.workers.dev${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(origin && { Origin: origin }) },
      ...(method === 'POST' && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    }),
    ENV
  )

/** A pretend Discord, which counts how often it is asked. */
function discord(answer: (url: string) => Response) {
  const calls: { url: string; body: string }[] = []
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), body: String(init?.body ?? '') })
    return answer(String(url))
  }) as typeof fetch
  return calls
}

test('only our page inside Discord may ask to sign in', async () => {
  const calls = discord(() => Response.json({ access_token: 'tok', refresh_token: 'keep-me-here' }))
  for (const origin of ['https://evil.example', 'https://999.discordsays.com', `${GAME}.evil.example`, `http://${APP}.discordsays.com`, 'null', 'http://localhost:5173']) {
    for (const path of ['/api/token', '/api/party-jwt']) {
      const res = await ask(path, { code: 'c' }, origin)
      assert.equal(res.status, 403, origin)
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), null, origin)
      assert.equal((await ask(path, null, origin, 'OPTIONS')).status, 403, origin)
    }
  }
  assert.equal(calls.length, 0, 'Discord was never asked')

  const res = await ask('/api/token', { code: 'c' })
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), GAME)
  assert.equal(res.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await res.json(), { access_token: 'tok' }, 'and nothing else of what Discord sent')
  assert.match(calls[0]!.body, /client_secret=hush/)
})

test('a failed sign-in says so without passing on what Discord said', async () => {
  const { warn } = console
  console.warn = () => {}
  try {
    discord(() => Response.json({ error: 'invalid_grant', error_description: 'secret detail' }, { status: 400 }))
    const res = await ask('/api/token', { code: 'used' })
    assert.equal(res.status, 400)
    assert.deepEqual(await res.json(), { error: 'sign_in_failed' })
  } finally {
    console.warn = warn
  }
  globalThis.fetch = (async () => {
    throw new Error('connect ECONNREFUSED 10.0.0.1')
  }) as typeof fetch
  assert.deepEqual(await (await ask('/api/token', { code: 'c' })).json(), { error: 'discord_unavailable' })
  for (const body of ['{', '[]', 'null', '7', '{"code":7}', JSON.stringify({ code: 'x'.repeat(9000) })]) {
    assert.equal((await ask('/api/token', body)).status, 400, body.slice(0, 20))
  }
})

test('a sign-in made for another app gets no pass, and ours gets one for one table', async () => {
  const me = (application: string) => () => Response.json({ application: { id: application }, user: { id: 'ada' } })
  discord(me('some-other-app'))
  assert.equal((await ask('/api/party-jwt', { access_token: 't', room: 'i-1' })).status, 401)
  discord(me(APP))
  assert.equal((await ask('/api/party-jwt', { access_token: 't' })).status, 400, 'no table')
  const { party_jwt } = (await (await ask('/api/party-jwt', { access_token: 't', room: 'i-1' })).json()) as { party_jwt: string }
  assert.ok(await checkJoinPass(party_jwt, ['pass-key'], { userId: 'ada', room: 'i-1' }))
})

test('the game server is as strict about whose app it was', async () => {
  const env = { JOIN_VERIFY: 'true', DISCORD_CLIENT_ID: APP }
  for (const [application, user, seated] of [[APP, 'ada', 1], ['other', 'ada', 0], [APP, 'bob', 0]] as const) {
    discord(() => Response.json({ application: { id: application }, user: { id: user } }))
    const room = makeRoom(env)
    await send(room, connect(room), { type: 'JOIN', userId: 'ada', name: 'Ada', accessToken: 't' })
    assert.equal(Object.keys(room.state.players).length, seated, `${application} ${user}`)
  }
})

// --- Saved profiles, with the real Supabase client and a pretend server

const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'a@example.test', app_metadata: {}, user_metadata: {}, created_at: '' }
const jwt = (exp: number) => `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: 'u1', exp })).toString('base64url')}.c2ln`
const session = (seconds: number, refresh: string) => {
  const expires_at = Math.floor(Date.now() / 1000) + seconds
  return { access_token: jwt(expires_at), refresh_token: refresh, token_type: 'bearer', expires_in: seconds, expires_at, user }
}

function profile(saved: Map<string, string>, server: (url: URL, body: Record<string, unknown>) => Response) {
  const storage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) }
  const calls: string[] = []
  const client = createClient('https://db.example.test', 'sb_publishable_test', {
    auth: { ...AUTH_OPTIONS, autoRefreshToken: false, storage, storageKey: 'saved' },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input))
        calls.push(url.pathname + url.search)
        return server(url, JSON.parse(String(init?.body || '{}')) as Record<string, unknown>)
      },
    },
  })
  return { client, calls }
}

test('signing in through Discord uses a one-time code only this browser can cash in', async () => {
  const saved = new Map<string, string>()
  const { client } = profile(saved, (_url, body) => Response.json(body.auth_code === 'code' && body.code_verifier ? session(3600, 'r1') : { error: 'bad' }, { status: body.code_verifier ? 200 : 400 }))
  const { data } = await client.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: 'https://imposter-game.site/play', skipBrowserRedirect: true } })
  const asked = new URL(data.url!).searchParams
  assert.equal(asked.get('code_challenge_method'), 's256')
  assert.ok(asked.get('code_challenge')!.length >= 43)
  const { data: got } = await client.auth.exchangeCodeForSession('code')
  assert.equal(got.session?.user.id, 'u1')

  const elsewhere = profile(new Map(), () => Response.json(session(3600, 'r1')))
  assert.ok((await elsewhere.client.auth.exchangeCodeForSession('code')).error, 'the code is no use in another browser')
})

test('a sign-in that ran out is renewed, and one that was ended elsewhere is dropped', async () => {
  const saved = new Map([['saved', JSON.stringify(session(-60, 'old'))]])
  const fresh = profile(saved, (_url, body) => Response.json(session(3600, `after-${String(body.refresh_token)}`)))
  assert.equal((await fresh.client.auth.getSession()).data.session?.refresh_token, 'after-old')
  assert.deepEqual(fresh.calls, ['/auth/v1/token?grant_type=refresh_token'])

  const ended = new Map([['saved', JSON.stringify(session(-60, 'old'))]])
  const gone = profile(ended, () => Response.json({ code: 'refresh_token_not_found', message: 'gone' }, { status: 400 }))
  assert.equal((await gone.client.auth.getSession()).data.session, null)
  assert.equal(ended.get('saved') ?? null, null)
})

test('signing out here and signing out everywhere are different requests', async () => {
  const saved = () => new Map([['saved', JSON.stringify(session(3600, 'r'))]])
  for (const scope of ['local', 'global', 'others'] as const) {
    const store = saved()
    const { client, calls } = profile(store, () => new Response(null, { status: 204 }))
    assert.equal((await client.auth.signOut({ scope })).error, null)
    assert.deepEqual(calls, [`/auth/v1/logout?scope=${scope}`])
    assert.equal(store.has('saved'), scope === 'others')
  }
})
