/** What a crash report may say. Used by the browser before sending and again by the server before keeping. */
export const ERROR_AREAS = ['screen', 'script', 'promise', 'discord', 'message', 'timer', 'request', 'room'] as const
export type ErrorArea = (typeof ERROR_AREAS)[number]

export type ErrorReport = { side: 'client' | 'server'; area: ErrorArea; release: string; text: string; spot: string }

const TEXT_MAX = 160
/** Quoted words that name code, not something a player typed. */
const CODE_BEFORE = /(?:reading|setting|property|evaluating|find variable:?|variable) $/i

/**
 * An error message with everything a person could have written taken out: quoted text, addresses, emails,
 * ids, room codes, long numbers and anything not plain English letters.
 */
export function scrub(message: string): string {
  return message
    .slice(0, 2_000)
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '<url>')
    .replace(/\S+@\S+/g, '<email>')
    .replace(/(?<!\w)(["'`“‘«])(.*?)(["'`”’»])/gs, (_all, open: string, inside: string, close: string, at: number, whole: string) =>
      CODE_BEFORE.test(whole.slice(0, at)) && /^[a-z_$][\w$]{0,30}$/i.test(inside) ? open + inside + close : '<text>'
    )
    // An odd quote mark would leave the rest of what somebody typed.
    .replace(/(?<!\w)["'`“‘«](?![a-z_$][\w$]*['"`]).*$/s, '<text>')
    .replace(/[^\x20-\x7e]+/g, '?')
    .replace(/\b(?=\w*\d)[\w-]{4,}\b|\b[A-Z0-9]{4,}\b|\b[\w-]{25,}\b/g, '<id>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TEXT_MAX)
}

/** The first line of our own code in the stack: `index.js:12:345`, without the address or the build hash. */
export function spotOf(stack: string | undefined): string {
  for (const line of (stack ?? '').split('\n').slice(0, 12)) {
    const m = /([\w.-]+)\.(js|ts|tsx|mjs)(?:\?[^:\s]*)?:(\d{1,6})(?::(\d{1,7}))?/.exec(line)
    if (m) return `${m[1]!.replace(/-[\w-]{8}$/, '').slice(0, 40)}.${m[2]}:${m[3]}${m[4] ? `:${m[4]}` : ''}`
  }
  return ''
}

/** Only real errors keep their message. Anything can be thrown, including what a player wrote. */
export function describe(error: unknown): { text: string; spot: string } {
  if (!(error instanceof Error)) return { text: `not an error: ${typeof error}`, spot: '' }
  const name = /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : 'Error'
  return { text: scrub(`${name}: ${error.message}`), spot: spotOf(error.stack) }
}

const cleanRelease = (v: unknown) => (typeof v === 'string' && /^[0-9a-f]{7,40}$/.test(v) ? v.slice(0, 7) : 'unknown')
const cleanSpot = (v: unknown) => (typeof v === 'string' && /^[\w.-]{1,50}:\d{1,6}(:\d{1,7})?$/.test(v) ? v : '')

/** A browser's report, trusted for nothing. */
export function readClientReport(raw: string): ErrorReport | null {
  if (raw.length > 2_000) return null
  try {
    const x = JSON.parse(raw) as Record<string, unknown> | null
    const area = ERROR_AREAS.find((a) => a === x?.area)
    if (!x || !area || typeof x.text !== 'string') return null
    return { side: 'client', area, release: cleanRelease(x.release), text: scrub(x.text), spot: cleanSpot(x.spot) }
  } catch {
    return null
  }
}

export const serverReport = (area: ErrorArea, error: unknown, release: unknown): ErrorReport => ({
  side: 'server',
  area,
  release: cleanRelease(release),
  ...describe(error),
})
