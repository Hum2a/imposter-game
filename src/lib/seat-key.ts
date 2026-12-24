const STORAGE_KEY = 'imposter-seat-key'

let memoryKey: string | null = null

/**
 * Secret that proves this browser owns its seat. Player ids are visible to the
 * whole table, so the server refuses an occupied seat without the matching key.
 * Falls back to a per-page key when storage is blocked.
 */
export function readSeatKey(): string {
  if (memoryKey) return memoryKey
  try {
    memoryKey = localStorage.getItem(STORAGE_KEY)
  } catch {
    /* storage blocked */
  }
  if (!memoryKey) {
    const bytes = crypto.getRandomValues(new Uint8Array(24))
    memoryKey = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    try {
      localStorage.setItem(STORAGE_KEY, memoryKey)
    } catch {
      /* storage blocked */
    }
  }
  return memoryKey
}
