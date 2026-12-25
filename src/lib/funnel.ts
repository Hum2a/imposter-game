import { isOff } from './flags.ts'
import type { SiteRoute } from './site-routes'

/** Must match the checks in supabase/migrations/018_funnel.sql. */
export const SOURCES = ['direct', 'link', 'qr', 'share', 'tables', 'replay', 'profile'] as const
export type Source = (typeof SOURCES)[number]
export type Step = 'visit' | 'return' | 'lobby' | 'start' | 'finish' | 'rematch'

/** How an invite link was handed over: `/play/CODE?via=qr`. */
export const VIA = 'via'
const SESSION_KEY = 'imposter_funnel'
const LAST_DAY_KEY = 'imposter_last_day'

export function sourceOf(route: SiteRoute, search: string): Source {
  const params = new URLSearchParams(search)
  const via = params.get(VIA)
  if (via === 'qr' || via === 'share') return via
  if (route === 'invite' || params.has('room')) return 'link'
  if (route === 'tables' || route === 'replay') return route
  return route === 'player' ? 'profile' : 'direct'
}

type Visit = { source: Source; done: Step[] }

function readVisit(): Visit | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as Partial<Visit> | null
    return v && SOURCES.includes(v.source as Source) && Array.isArray(v.done) ? (v as Visit) : null
  } catch {
    return null
  }
}

type Navigatorish = { doNotTrack?: string | null; globalPrivacyControl?: boolean }

/** Asking not to be counted is respected, in either of the ways browsers say it. */
export const mayCount = (nav: Navigatorish) => nav.doNotTrack !== '1' && nav.globalPrivacyControl !== true

function send(step: Step, source: Source): void {
  const url = import.meta.env?.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !key || isOff('analytics')) return
  // A plain request, so the front page does not have to load the database client.
  void fetch(`${url}/rest/v1/rpc/count_step`, {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json', apikey: key },
    body: JSON.stringify({ p_step: step, p_source: source }),
  }).catch(() => {})
}

/** Adds one to today's total, once per tab for each step. Nothing about the visitor goes with it. */
export function countStep(step: Step, post: typeof send = send): void {
  const visit = readVisit()
  if (!visit || visit.done.includes(step)) return
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...visit, done: [...visit.done, step] }))
  } catch {
    return
  }
  post(step, visit.source)
}

/** The first page of a tab decides where the visit came from. */
export function countVisit(route: SiteRoute, search: string, post: typeof send = send): void {
  if (!mayCount(navigator as Navigatorish) || readVisit()) return
  const today = new Date().toISOString().slice(0, 10)
  let before: string | null = null
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ source: sourceOf(route, search), done: [] } satisfies Visit))
    before = localStorage.getItem(LAST_DAY_KEY)
    localStorage.setItem(LAST_DAY_KEY, today)
  } catch {
    /* private mode: countStep will find nothing to add to */
  }
  countStep('visit', post)
  if (before && before !== today) countStep('return', post)
}

/** A round began or ended for somebody playing. Practice against bots does not count. */
export function countRound(at: 'start' | 'finish', post: typeof send = send): void {
  if (at === 'start' && readVisit()?.done.includes('finish')) countStep('rematch', post)
  else countStep(at, post)
}
