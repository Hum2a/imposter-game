import { routePartykitRequest } from 'partyserver'
import {
  discordActivityOriginsAllowed,
  isWebSocketOriginAllowed,
  parseAllowedWebOrigins,
} from './allowed-origins'
import { normalizePartyPathname } from './party-path'
import { ImposterRoom, type PartyEnv } from './room'

export { ImposterRoom }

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
  if (!isWebSocketOriginAllowed(origin, allowed, allowDiscord)) {
    return new Response('Forbidden origin', { status: 403 })
  }
  return request
}

export default {
  async fetch(request: Request, env: PartyEnv): Promise<Response> {
    const routed = await routePartykitRequest(rewritePartyPath(request), env, {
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
  },
}
