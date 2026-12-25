/** Query param for shareable web lobby codes (`?room=ABCD12`). */
export const PARTY_ROOM_QUERY = 'room'

const DISCORD_LOBBY_SUFFIX_KEY = 'imposter-discord-lobby-suffix'

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/**
 * Normalizes user input to A–Z / 2–9 only. Returns null if length is outside 4–16.
 */
export function normalizeLobbyCode(raw: string): string | null {
  const s = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (s.length < 4 || s.length > 16) return null
  return s
}

export function generateLobbyCode(length = 6): string {
  let out = ''
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (cryptoObj?.getRandomValues) {
    const buf = new Uint8Array(length)
    cryptoObj.getRandomValues(buf)
    for (let i = 0; i < length; i++) {
      out += CODE_CHARS[buf[i]! % CODE_CHARS.length]
    }
    return out
  }
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  }
  return out
}

/** PartyKit room id for a web lobby (after code is normalized). */
export function partyRoomIdFromNormalizedCode(normalized: string): string {
  return `lobby-${normalized}`
}

/** Human/shareable code from a web `lobby-*` id, or Discord `base__SUFFIX` suffix. */
export function displayInviteCodeFromPartyRoomId(id: string): string | null {
  if (id.startsWith('lobby-')) {
    const inner = id.slice(6)
    return normalizeLobbyCode(inner) ? inner : null
  }
  const idx = id.indexOf('__')
  if (idx !== -1 && idx < id.length - 2) {
    const suf = id.slice(idx + 2)
    return normalizeLobbyCode(suf) ? suf : null
  }
  return null
}

export function buildDiscordPartyRoomId(
  base: string,
  suffix: string | null | undefined
): string {
  const n = suffix?.trim() ? normalizeLobbyCode(suffix) : null
  if (!n) return base
  return `${base}__${n}`
}

export function readDiscordLobbySuffix(): string {
  if (typeof sessionStorage === 'undefined') return ''
  try {
    return sessionStorage.getItem(DISCORD_LOBBY_SUFFIX_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function writeDiscordLobbySuffix(s: string): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    const t = s.trim().toUpperCase()
    if (!t) sessionStorage.removeItem(DISCORD_LOBBY_SUFFIX_KEY)
    else sessionStorage.setItem(DISCORD_LOBBY_SUFFIX_KEY, t)
  } catch {
    /* private mode */
  }
}

export const SESSION_ROOM = 'imposter-dev-party-room'

/** The web table this tab was last at. Lives here so the front page need not load the accounts code. */
export function peekStoredWebLobbyCode(): string | null {
  try {
    const existing = sessionStorage.getItem(SESSION_ROOM)
    return existing?.startsWith('lobby-') ? normalizeLobbyCode(existing.slice('lobby-'.length)) : null
  } catch {
    return null
  }
}

export function syncWebUrlToLobbyCode(normalizedCode: string): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  url.searchParams.set(PARTY_ROOM_QUERY, normalizedCode)
  window.history.replaceState({}, '', url.toString())
}

/** The code in `/play/CODE`, or null when it cannot be one. */
export function lobbyCodeFromPath(pathname: string): string | null {
  const raw = pathname.replace(/^\/play\//, '').replace(/\/+$/, '')
  try {
    return normalizeLobbyCode(decodeURIComponent(raw))
  } catch {
    return null
  }
}

/** Straight into the game. `/play/CODE` shows who is there first. */
export const playPath = (code: string) => `/play?${PARTY_ROOM_QUERY}=${encodeURIComponent(code)}`

/** Invite link for a lobby code. Nothing else from the address bar goes into it. */
export function buildWebInviteUrl(normalizedCode: string, via?: 'qr' | 'share'): string {
  if (typeof window === 'undefined') return ''
  return `${window.location.origin}/play/${encodeURIComponent(normalizedCode)}${via ? `?via=${via}` : ''}`
}
