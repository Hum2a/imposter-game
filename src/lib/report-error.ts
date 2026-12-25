import { describe, type ErrorArea } from '../../server/src/error-report.ts'
import { mayCount } from './funnel.ts'
import { gameServerUrl } from './room-preview.ts'

const PER_TAB = 5
const told = new Set<string>()

declare const __RELEASE__: string
const release = () => (typeof __RELEASE__ === 'string' ? __RELEASE__ : 'unknown')

/** Discord only lets the page talk to its own address, where `/party` leads to the game server. */
const endpoint = () =>
  window.location.hostname.endsWith('.discordsays.com') ? '/party/errors' : gameServerUrl() && `${gameServerUrl()}/errors`

type Post = (url: string, body: string) => void
const send: Post = (url, body) => void fetch(url, { method: 'POST', body, keepalive: true }).catch(() => {})

/** Tells the game server that something broke, with no names, words, codes or addresses. Each problem once per tab. */
export function reportError(area: ErrorArea, error: unknown, post: Post = send): void {
  try {
    if (!mayCount(navigator as Parameters<typeof mayCount>[0])) return
    const { text, spot } = describe(error)
    const key = `${area}|${text}|${spot}`
    const url = endpoint()
    if (!url || told.has(key) || told.size >= PER_TAB) return
    told.add(key)
    post(url, JSON.stringify({ area, text, spot, release: release() }))
  } catch {
    /* reporting must never be the thing that breaks */
  }
}
