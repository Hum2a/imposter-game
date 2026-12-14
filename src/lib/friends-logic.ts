/**
 * Pure friends rules (MUD-279), mirroring the server enforcement in
 * supabase/migrations/010_friends.sql. The SQL functions are the authority;
 * these exist so the client can explain limits before/after a call and so
 * the rules are unit-testable without a live Supabase project.
 */

export const FRIEND_REQUEST_LIMIT_24H = 20
export const FRIEND_REQUEST_WINDOW_MS = 24 * 60 * 60 * 1000
export const DECLINE_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000
export const LOBBY_INVITE_LIMIT = 10
export const LOBBY_INVITE_WINDOW_MS = 10 * 60 * 1000
export const LOBBY_INVITE_TTL_MS = 30 * 60 * 1000
export const PRESENCE_ONLINE_WINDOW_MS = 5 * 60 * 1000

/** Canonical friendship pair ordering (user_a < user_b). */
export function canonicalPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a]
}

/** Count timestamps inside the rolling window ending at `now`. */
export function countInWindow(timestamps: number[], now: number, windowMs: number): number {
  return timestamps.filter((t) => t > now - windowMs && t <= now).length
}

export function friendRequestRateLimited(sentAt: number[], now: number): boolean {
  return countInWindow(sentAt, now, FRIEND_REQUEST_WINDOW_MS) >= FRIEND_REQUEST_LIMIT_24H
}

export function lobbyInviteRateLimited(sentAt: number[], now: number): boolean {
  return countInWindow(sentAt, now, LOBBY_INVITE_WINDOW_MS) >= LOBBY_INVITE_LIMIT
}

/** After a decline, the same sender waits 7 days before re-requesting. */
export function declineCooldownActive(declinedAt: number | null, now: number): boolean {
  return declinedAt !== null && declinedAt > now - DECLINE_COOLDOWN_MS
}

export type SendRequestOutcome =
  | { kind: 'pending' }
  | { kind: 'accepted' }
  | { kind: 'blocked' }
  | { kind: 'rate_limited' }
  | { kind: 'decline_cooldown' }
  | { kind: 'invalid' }

/**
 * Decide what sending a request should do, given the current relationship.
 * A pending request from them to you means mutual intent: it accepts.
 * A block either way is reported generically (never reveal who blocked).
 */
export function resolveSendRequest(input: {
  me: string
  target: string
  alreadyFriends: boolean
  pendingFromTarget: boolean
  blockedEitherWay: boolean
  sentAt: number[]
  lastDeclinedAt: number | null
  now: number
}): SendRequestOutcome {
  if (!input.target || input.target === input.me) return { kind: 'invalid' }
  if (input.blockedEitherWay) return { kind: 'blocked' }
  if (input.alreadyFriends || input.pendingFromTarget) return { kind: 'accepted' }
  if (declineCooldownActive(input.lastDeclinedAt, input.now)) {
    return { kind: 'decline_cooldown' }
  }
  if (friendRequestRateLimited(input.sentAt, input.now)) return { kind: 'rate_limited' }
  return { kind: 'pending' }
}

/** Online = heartbeat within the last 5 minutes. No last-seen is exposed. */
export function isOnline(lastSeenAt: number | null, now: number): boolean {
  return lastSeenAt !== null && lastSeenAt > now - PRESENCE_ONLINE_WINDOW_MS
}

/** Invites die after 30 minutes or when their lobby closes, whichever first. */
export function lobbyInviteExpired(
  createdAt: number,
  now: number,
  lobbyStillOpen: boolean
): boolean {
  return !lobbyStillOpen || now >= createdAt + LOBBY_INVITE_TTL_MS
}

/** Friends require a signed-in (non-anonymous) account. */
export function friendsRequireSignIn(identityMode: string): boolean {
  return identityMode === 'guest' || identityMode === 'cloud_anonymous'
}
