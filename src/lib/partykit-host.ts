/**
 * `VITE_PARTYKIT_HOST` should be hostname only, e.g. `imposter-party.<account>.workers.dev` or `localhost:1999`.
 * PartySocket chooses `wss://` vs `ws://` itself — a leading `https://` breaks the WebSocket URL.
 * This normalizes values from Cloudflare / copy-paste that include a scheme.
 */
export const PARTY_NAME = 'main'

/**
 * Discord URL mappings use the prefix `/party`. PartySocket's `prefix` is the
 * path segment before `/${party}/${room}`, so `party/parties` becomes
 * `/party/parties/main/<room>`. Discord strips `/party` and the Worker receives
 * `/parties/main/<room>`. The Worker also accepts the prefix if it is left on.
 */
export const DISCORD_PARTY_PREFIX = 'party/parties'

export function normalizedPartyKitHost(): string {
  const raw = import.meta.env.VITE_PARTYKIT_HOST
  if (raw == null || typeof raw !== 'string') return ''
  const t = raw.trim()
  if (!t) return ''
  return t.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

/**
 * Inside a Discord Activity every socket must stay on the iframe host so the
 * `/party` URL mapping can reach the PartyServer worker. The open web talks to
 * the worker directly at `/parties/main/<room>`.
 */
export function partySocketConnectOptions(input: {
  configuredHost: string
  discordActivity: boolean
  pageHost?: string
  pageProtocol?: string
}): { host: string; party: string; protocol?: 'ws' | 'wss'; prefix?: string } {
  if (input.discordActivity && input.pageHost) {
    return {
      host: input.pageHost,
      party: PARTY_NAME,
      protocol: input.pageProtocol === 'http:' ? 'ws' : 'wss',
      prefix: DISCORD_PARTY_PREFIX,
    }
  }
  return { host: input.configuredHost, party: PARTY_NAME }
}
