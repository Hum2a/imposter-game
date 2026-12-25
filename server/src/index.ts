import { routePartykitRequest } from 'partyserver'
import {
  discordActivityOriginsAllowed,
  isWebSocketOriginAllowed,
  parseAllowedWebOrigins,
} from './allowed-origins'
import { knocksTooOften, withAddress } from './door'
import { handleErrors, reportServerError } from './errors'
import { handleStatus } from './flags'
import { normalizePartyPathname } from './party-path'
import { handleSpeed } from './speed'
import { ImposterRoom, type PartyEnv } from './room'
import { handleTables, TableDirectory } from './tables'

import { handleReplays, SharedReplay } from './replays'

export { ImposterRoom, SharedReplay, TableDirectory }

function rewritePartyPath(request: Request): Request {
  const url = new URL(request.url)
  const next = normalizePartyPathname(url.pathname)
  if (next === url.pathname) return request
  url.pathname = next
  return new Request(url, request)
}

function rejectForbiddenOrigin(request: Request, env: PartyEnv): Response | Request {
  const allowed = parseAllowedWebOrigins(env.ALLOWED_WEB_ORIGINS)
  if (allowed.length === 0) return request
  const allowDiscord = discordActivityOriginsAllowed(env.ALLOW_DISCORD_ACTIVITY_ORIGINS)
  const origin = request.headers.get('Origin')
  // A browser leaves it out only when a page reads from its own address, as the game does inside Discord.
  const reading = request.method === 'GET' && !request.headers.has('Upgrade')
  if (origin === null && reading) return request
  if (!isWebSocketOriginAllowed(origin, allowed, allowDiscord)) {
    return new Response('Forbidden origin', { status: 403 })
  }
  return request
}

async function answer(request: Request, env: PartyEnv): Promise<Response> {
  const allowed = rejectForbiddenOrigin(request, env)
  if (!(allowed instanceof Response) && (await knocksTooOften(request, env.Door))) {
    return new Response('Too many requests', { status: 429, headers: { 'Access-Control-Allow-Origin': '*', 'Retry-After': '60' } })
  }
  const tables = allowed instanceof Response ? null : ((await handleTables(request, env)) ?? (await handleReplays(request, env)) ?? (await handleErrors(request, env)) ?? (await handleSpeed(request, env)) ?? (await handleStatus(request, env)))
  if (tables) return tables
  // Only rooms: the table list and replays are not for the open web to call.
  const routed = await routePartykitRequest(withAddress(rewritePartyPath(request)), { Main: env.Main }, {
    onBeforeConnect(req) {
      return rejectForbiddenOrigin(req, env)
    },
    onBeforeRequest(req) {
      return rejectForbiddenOrigin(req, env)
    },
    // Invite previews: read-only, and nothing here depends on cookies.
    cors: true,
  })
  return routed ?? new Response('Not Found', { status: 404 })
}

export default {
  async fetch(request: Request, env: PartyEnv, ctx: ExecutionContext): Promise<Response> {
    try {
      return await answer(request, env)
    } catch (error) {
      ctx.waitUntil(reportServerError(env, 'request', error))
      return new Response('Something broke', { status: 500, headers: { 'Access-Control-Allow-Origin': '*' } })
    }
  },
}
