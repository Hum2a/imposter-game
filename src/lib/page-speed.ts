import { gradeOf, type SpeedDevice, type SpeedMetric, type SpeedReport, type SpeedScreen } from '../../server/src/speed-report.ts'
import { isWeak, thisDevice } from './device.ts'
import { isOff } from './flags.ts'
import { mayCount } from './funnel.ts'

const seen = new Map<SpeedMetric, string>()
let screen: SpeedScreen = 'other'
let sent = false

/** Which screen is up, so a slow press counts against the screen it happened on. */
export function setSpeedScreen(now: SpeedScreen): void {
  screen = now
}

export function noteSpeed(metric: SpeedMetric, value: number): void {
  seen.set(metric, `${metric}:${screen}:${gradeOf(metric, value)}`)
}

/** The first time this page has a seat. Coming back to the table later says nothing about the start. */
export function noteSeat(now = performance.now()): void {
  if (seen.has('SEAT')) return
  performance.mark('seat')
  noteSpeed('SEAT', now)
}

export const deviceClass = (weak: boolean, touch: boolean): SpeedDevice => (weak ? 'weak' : touch ? 'phone' : 'computer')

type Post = (report: SpeedReport) => void

const send: Post = (report) => {
  if (report.place === 'discord') {
    void fetch('/party/speed', { method: 'POST', keepalive: true, body: JSON.stringify(report) }).catch(() => {})
    return
  }
  const url = import.meta.env?.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !key) return
  void fetch(`${url}/rest/v1/rpc/count_speed`, {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json', apikey: key },
    body: JSON.stringify({ p_device: report.device, p_place: report.place, p_seen: report.seen }),
  }).catch(() => {})
}

/** Once per visit, when the page is put away: only then are the numbers final. */
export function sendSpeed(post: Post = send): void {
  if (sent || seen.size === 0 || isOff('analytics') || !mayCount(navigator as Parameters<typeof mayCount>[0])) return
  sent = true
  post({
    device: deviceClass(isWeak(thisDevice()), window.matchMedia('(pointer: coarse)').matches),
    place: window.location.hostname.endsWith('.discordsays.com') ? 'discord' : 'web',
    seen: [...seen.values()],
  })
}

/** Measures how the page feels, and says only "good", "fair" or "poor". */
export function startSpeed(): void {
  if (!import.meta.env.PROD) return
  const start = async () => {
    // The browser keeps the early numbers, so this can wait until the page is up.
    const { onCLS, onINP, onLCP } = await import('web-vitals')
    const note = ({ name, value }: { name: string; value: number }) => noteSpeed(name as SpeedMetric, value)
    onLCP(note, { reportAllChanges: true })
    onINP(note, { reportAllChanges: true })
    onCLS(note, { reportAllChanges: true })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) sendSpeed()
    })
  }
  const later = () => window.setTimeout(() => void start().catch(() => {}), 2000)
  if (document.readyState === 'complete') later()
  else window.addEventListener('load', later, { once: true })
}
