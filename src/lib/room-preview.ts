import { partyRoomIdFromNormalizedCode } from './party-room.ts'
import { normalizedPartyKitHost, PARTY_NAME } from './partykit-host.ts'

export type RoomPreview =
  | { status: 'open'; players?: number; host?: string | null; playing?: boolean }
  | { status: 'empty' }
  /** The server could not be asked. */
  | { status: 'unknown' }

const isLocal = (host: string) => /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host)

/** The game server over plain web requests. Empty when it is not set up. */
export function gameServerUrl(): string {
  const host = normalizedPartyKitHost()
  return host ? `${isLocal(host) ? 'http' : 'https'}://${host}` : ''
}

/** Asks the room whether anyone is there, without joining it. */
export async function fetchRoomPreview(code: string): Promise<RoomPreview> {
  const server = gameServerUrl()
  if (!server) return { status: 'unknown' }
  const room = encodeURIComponent(partyRoomIdFromNormalizedCode(code))
  const url = `${server}/parties/${PARTY_NAME}/${room}`
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6_000) })
    if (!res.ok) return { status: 'unknown' }
    const data = (await res.json()) as Record<string, unknown>
    if (typeof data.open !== 'boolean') return { status: 'unknown' }
    if (!data.open) return { status: 'empty' }
    return {
      status: 'open',
      players: typeof data.players === 'number' ? data.players : undefined,
      host: typeof data.host === 'string' ? data.host : null,
      playing: data.playing === true,
    }
  } catch {
    return { status: 'unknown' }
  }
}
