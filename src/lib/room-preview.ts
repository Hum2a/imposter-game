import { partyRoomIdFromNormalizedCode } from './party-room'
import { normalizedPartyKitHost, PARTY_NAME } from './partykit-host'

export type RoomPreview =
  | { status: 'open'; players?: number; host?: string | null; playing?: boolean }
  | { status: 'empty' }
  /** The server could not be asked. */
  | { status: 'unknown' }

const isLocal = (host: string) => /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host)

/** Asks the room whether anyone is there, without joining it. */
export async function fetchRoomPreview(code: string): Promise<RoomPreview> {
  const host = normalizedPartyKitHost()
  if (!host) return { status: 'unknown' }
  const room = encodeURIComponent(partyRoomIdFromNormalizedCode(code))
  const url = `${isLocal(host) ? 'http' : 'https'}://${host}/parties/${PARTY_NAME}/${room}`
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
