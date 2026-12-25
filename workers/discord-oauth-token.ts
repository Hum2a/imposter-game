/**
 * Cloudflare Worker — Discord OAuth2 token exchange + optional Partykit join JWT mint.
 *
 * Deploy: `npx wrangler deploy -c wrangler.worker.toml` from repo root.
 * Secrets: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `PARTYKIT_JWT_SECRET` (for `/api/party-jwt`)
 *
 * Discord URL mappings: `/api/token`, `/api/party-jwt`, and `/api/interactions` → this Worker (same host).
 */

import { discordUserOf, writeJoinPass } from './party-jwt'
import { interactionResponse } from './discord-interactions'
import { verifyDiscordInteractionSignature } from './discord-signature'

/** Far more than a sign-in code or a pass request needs. */
const MAX_BODY = 8000

/**
 * Only the game inside Discord signs in here, so only its page may ask. A browser always names the page
 * a POST comes from; a request without one is not from a page, and has nobody's sign-in to abuse. There
 * are no cookies, so another site could not borrow one either way.
 */
export function fromOurGame(request: Request, clientId: string | undefined): boolean {
  const origin = request.headers.get('Origin')
  if (origin === null) return true
  const { origin: self, hostname } = new URL(request.url)
  if (origin === self || (clientId && origin === `https://${clientId}.discordsays.com`)) return true
  return ['localhost', '127.0.0.1'].includes(hostname) && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname
    // Discord's own servers call this one, and prove it with a signature.
    if (path.endsWith('/api/interactions')) return handleInteractions(request, env)
    if (!path.endsWith('/api/token') && !path.endsWith('/api/party-jwt')) return new Response('Not found', { status: 404 })
    if (!fromOurGame(request, env.DISCORD_CLIENT_ID)) return json({ error: 'forbidden_origin' }, 403)

    const origin = request.headers.get('Origin')
    const headers = { Vary: 'Origin', 'Cache-Control': 'no-store', ...(origin && { 'Access-Control-Allow-Origin': origin }) }
    if (request.method === 'OPTIONS') {
      const allow = { 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' }
      return new Response(null, { status: 204, headers: { ...headers, ...allow } })
    }
    if (request.method !== 'POST') return new Response('Not found', { status: 404 })
    const answer = await (path.endsWith('/api/token') ? signIn(request, env) : joinPass(request, env))
    for (const [name, value] of Object.entries(headers)) answer.headers.set(name, value)
    return answer
  },
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await request.text()
    const body = text.length > MAX_BODY ? null : (JSON.parse(text) as unknown)
    return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Swaps Discord's one-time code for a sign-in. The app's secret stays here. */
async function signIn(request: Request, env: Env): Promise<Response> {
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) return json({ error: 'not_configured' }, 503)
  const code = (await readBody(request))?.code
  if (typeof code !== 'string' || !code) return json({ error: 'missing_code' }, 400)

  const params = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    client_secret: env.DISCORD_CLIENT_SECRET,
    grant_type: 'authorization_code',
    code,
  })
  if (env.DISCORD_REDIRECT_URI) params.set('redirect_uri', env.DISCORD_REDIRECT_URI)
  try {
    const res = await fetch('https://discord.com/api/oauth2/token', { method: 'POST', body: params, signal: AbortSignal.timeout(8000) })
    const { access_token } = (await res.json()) as { access_token?: unknown }
    // Discord's own words stay here: they are for us, not for whoever asked.
    if (!res.ok || typeof access_token !== 'string') {
      console.warn(JSON.stringify({ event: 'sign_in_failed', status: res.status }))
      return json({ error: 'sign_in_failed' }, res.status >= 500 ? 502 : 400)
    }
    return json({ access_token }, 200)
  } catch {
    return json({ error: 'discord_unavailable' }, 502)
  }
}

async function joinPass(request: Request, env: Env): Promise<Response> {
  const secret = env.PARTYKIT_JWT_SECRET?.trim()
  if (!secret || !env.DISCORD_CLIENT_ID) return json({ error: 'party_jwt_not_configured' }, 503)
  const body = await readBody(request)
  const { access_token: token, room } = body ?? {}
  if (typeof token !== 'string' || !token || typeof room !== 'string' || !room || room.length > 200) {
    return json({ error: 'missing_token_or_room' }, 400)
  }
  const userId = await discordUserOf(token, env.DISCORD_CLIENT_ID)
  return userId ? json({ party_jwt: await writeJoinPass(userId, room, secret) }, 200) : json({ error: 'discord_token_invalid' }, 401)
}

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

async function handleInteractions(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response('Not found', { status: 404 })
  }
  const publicKey = env.DISCORD_PUBLIC_KEY?.trim()
  if (!publicKey) {
    return json({ error: 'interactions_not_configured' }, 503)
  }
  const rawBody = await request.text()
  const signature = request.headers.get('X-Signature-Ed25519') ?? ''
  const timestamp = request.headers.get('X-Signature-Timestamp') ?? ''
  const ok = await verifyDiscordInteractionSignature(publicKey, signature, timestamp, rawBody)
  if (!ok) return new Response('invalid request signature', { status: 401 })

  let body: { type?: number; data?: { name?: string } }
  try {
    body = JSON.parse(rawBody) as { type?: number; data?: { name?: string } }
  } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  const payload = interactionResponse(body)
  if (!payload) return json({ error: 'Unsupported interaction' }, 400)
  return json(payload, 200)
}

interface Env {
  DISCORD_CLIENT_ID: string
  DISCORD_CLIENT_SECRET: string
  DISCORD_REDIRECT_URI?: string
  DISCORD_PUBLIC_KEY?: string
  PARTYKIT_JWT_SECRET?: string
}
