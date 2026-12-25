import { isDiscordActivityOrigin } from './allowed-origins'

/** Cloudflare's rate limiter (`[[ratelimits]]` in wrangler.party.toml). Free, and absent in unit tests. */
export type RateLimiter = { limit(options: { key: string }): Promise<{ success: boolean }> }

/** Set by the entry on every request to a room, so a client cannot choose its own. */
export const FROM_HEADER = 'X-Imposter-From'

/**
 * Where a request comes from, or '' when that says nothing about who it is: Discord's proxy brings all
 * of its players in through a few shared addresses. A web room is never opened through Discord, so
 * claiming to be Discord does not get anybody around the limit there.
 */
export function networkAddress(request: Request): string {
  const address = request.headers.get('CF-Connecting-IP') ?? ''
  if (['', '127.0.0.1', '::1'].includes(address)) return ''
  const webRoom = /\/lobby-[^/]*\/?$/.test(new URL(request.url).pathname)
  return !webRoom && isDiscordActivityOrigin(request.headers.get('Origin')) ? '' : address
}

/** True when one address keeps knocking: guessing codes, opening rooms or flooding the table list. */
export async function knocksTooOften(request: Request, limiter: RateLimiter | undefined): Promise<boolean> {
  const address = networkAddress(request)
  if (!limiter || !address) return false
  try {
    return !(await limiter.limit({ key: address })).success
  } catch {
    // A broken limiter must not close the game.
    return false
  }
}

export function withAddress(request: Request): Request {
  const next = new Request(request)
  next.headers.set(FROM_HEADER, networkAddress(request))
  return next
}
