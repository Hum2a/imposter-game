/** Seat hand-over helpers for the room. */

/** Nobody can guess one of these before it runs out. No vowels, so no accidental words. */
const ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ23456789'
const CODE_LENGTH = 16
export const SEAT_CODE_MS = 5 * 60_000

export function makeSeatCode(): string {
  let code = ''
  while (code.length < CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
      // Skip the bytes that would make some letters likelier than others.
      if (byte < 252 && code.length < CODE_LENGTH) code += ALPHABET[byte % ALPHABET.length]
    }
  }
  return code
}

/** Move one player's entry in a table keyed by player id, keeping its place in the order. */
export function renameKey<V>(table: Record<string, V>, from: string, to: string): Record<string, V> {
  return Object.fromEntries(Object.entries(table).map(([id, v]) => [id === from ? to : id, v]))
}
