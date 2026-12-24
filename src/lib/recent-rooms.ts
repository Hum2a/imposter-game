import { normalizeLobbyCode } from './party-room.ts'

/** The last few lobbies played in, on this device only. */
const KEY = 'imposter-recent-rooms'
export const MAX_RECENT_ROOMS = 5

export type RecentRoom = { code: string; at: number }

export function readRecentRooms(): RecentRoom[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved
      .filter(
        (r): r is RecentRoom =>
          typeof r?.code === 'string' &&
          normalizeLobbyCode(r.code) === r.code &&
          typeof r.at === 'number'
      )
      .slice(0, MAX_RECENT_ROOMS)
  } catch {
    return []
  }
}

export function addRecentRoom(code: string, at = Date.now()) {
  const rest = readRecentRooms().filter((r) => r.code !== code)
  try {
    localStorage.setItem(KEY, JSON.stringify([{ code, at }, ...rest].slice(0, MAX_RECENT_ROOMS)))
  } catch {
    /* storage blocked: nothing to remember */
  }
}

export function clearRecentRooms() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* storage blocked */
  }
}
