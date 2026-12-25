/** How the page and the game server talk. The same number as `src/lib/protocol.ts`; docs/RELEASES.md says when to raise it. */
export const PROTOCOL = 1

/** Pages older than this are asked to reload instead of being seated. Pages from before 25 December 2026 say nothing, which counts as 0. */
export const OLDEST_CLIENT = 0

export const protocolOf = (said: unknown): number => (typeof said === 'number' && Number.isInteger(said) && said > 0 ? said : 0)

/** The page knocks to keep the line open; Cloudflare answers without waking the table. */
export const PING = 'ping'
export const PONG = 'pong'
