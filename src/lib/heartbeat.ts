import { PING } from '../../server/src/protocol.ts'

/** Cloudflare hangs up on a line that stays silent, and a sleeping table is silent. */
export const EVERY_MS = 50_000
/** No answer for this long means the line is dead, even if the browser still calls it open. */
export const PATIENCE_MS = 8_000

type Line = { readonly readyState: number; send(text: string): unknown; reconnect(): void }
const OPEN = 1

/** Knocks now and then, and at once when the page is looked at again: a phone that slept often has a dead line. */
export function startHeartbeat(line: Line) {
  let answer: ReturnType<typeof setTimeout> | undefined
  const heard = () => {
    clearTimeout(answer)
    answer = undefined
  }
  const knock = () => {
    if (line.readyState !== OPEN || answer !== undefined) return
    line.send(PING)
    answer = setTimeout(() => {
      answer = undefined
      if (line.readyState === OPEN) line.reconnect()
    }, PATIENCE_MS)
  }
  const timer = setInterval(knock, EVERY_MS)
  const looked = () => {
    if (document.visibilityState === 'visible') knock()
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', looked)
  return {
    /** Call for everything that arrives: any message proves the line works. */
    heard,
    stop: () => {
      heard()
      clearInterval(timer)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', looked)
    },
  }
}
