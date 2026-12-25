/**
 * Privacy-friendly analytics (R2). Enable with `VITE_PLAUSIBLE_DOMAIN` (and optional script URL).
 * Events use generic names; props are coerced to strings (no PII).
 */

import { isOff } from './flags.ts'

/** The page, without the room code: `/play/CODE`, `?room=` and the hash never leave the browser. */
export function analyticsUrl(href: string): string {
  const url = new URL(href)
  return url.origin + url.pathname.replace(/^\/(play|player|replay)\/.*/, '/$1')
}

export type AnalyticsProps = Record<string, string | number | boolean>

declare global {
  interface Window {
    plausible?: (
      eventName: string,
      options?: { u?: string; props?: Record<string, string | number | boolean> }
    ) => void
  }
}

let initStarted = false

function toPlausibleProps(props: AnalyticsProps): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  for (const [k, v] of Object.entries(props)) {
    out[k] = typeof v === 'boolean' || typeof v === 'number' ? v : String(v).slice(0, 64)
  }
  return out
}

/** Fire a custom event when Plausible is loaded, or log in dev when disabled. */
export function trackEvent(name: string, props?: AnalyticsProps): void {
  if (typeof window === 'undefined' || isOff('analytics')) return
  if (window.plausible) {
    window.plausible(name, {
      u: analyticsUrl(window.location.href),
      ...(props ? { props: toPlausibleProps(props) } : {}),
    })
    return
  }
  if (import.meta.env.DEV) {
    console.debug('[analytics]', name, props ?? '')
  }
}

/**
 * Needs Plausible's "manual" script: the normal one sends the full address, room code included.
 * Injects Plausible when `VITE_PLAUSIBLE_DOMAIN` is set; otherwise no third-party script.
 * First `AppOpen` runs after script load (or via dev console when analytics is off).
 */
export function initAnalytics(): void {
  if (initStarted || typeof window === 'undefined') return
  initStarted = true

  const domain = import.meta.env.VITE_PLAUSIBLE_DOMAIN?.trim()
  if (!domain || isOff('analytics')) {
    trackEvent('AppOpen')
    return
  }

  const src =
    import.meta.env.VITE_PLAUSIBLE_SCRIPT_URL?.trim() || 'https://plausible.io/js/script.manual.js'
  const s = document.createElement('script')
  s.defer = true
  s.setAttribute('data-domain', domain)
  s.src = src
  s.onload = () => {
    trackEvent('pageview')
    trackEvent('AppOpen')
  }
  document.head.appendChild(s)
}
