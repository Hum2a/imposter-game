/** Discord Activity proxy: page origin is `https://<CLIENT_ID>.discordsays.com`. */
const DISCORD_ACTIVITY_PROXY = /^https:\/\/[0-9]+\.discordsays\.com$/i

export const isDiscordActivityOrigin = (origin: string | null) => DISCORD_ACTIVITY_PROXY.test(origin ?? '')

export function parseAllowedWebOrigins(raw: string | undefined): string[] {
  if (raw === undefined || typeof raw !== 'string' || !raw.trim()) return []
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function discordActivityOriginsAllowed(raw: string | undefined): boolean {
  if (raw === undefined || raw === '') return true
  const v = raw.trim().toLowerCase()
  return v !== 'false' && v !== '0' && v !== 'no'
}

/** "https://*.example.dev" stands for one name in front, for preview copies. */
function matches(origin: string, allowed: string): boolean {
  if (!allowed.startsWith('https://*.')) return origin === allowed
  const rest = allowed.slice('https://*'.length)
  const name = origin.slice('https://'.length, -rest.length)
  return origin.startsWith('https://') && origin.endsWith(rest) && /^[a-z0-9-]+$/.test(name)
}

export function isWebSocketOriginAllowed(
  origin: string | null,
  allowedList: string[],
  allowDiscordActivityProxy: boolean
): boolean {
  if (allowedList.length === 0) return true
  const o = origin ?? ''
  if (!o) return false
  if (allowedList.some((allowed) => matches(o, allowed))) return true
  if (allowDiscordActivityProxy && isDiscordActivityOrigin(o)) return true
  return false
}
