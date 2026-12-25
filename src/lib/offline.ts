import { useSyncExternalStore } from 'react'

import { isDiscordActivity } from './discord-context'
import { thisDevice } from './device'
import { PROTOCOL } from './protocol'

declare const __RELEASE__: string

const HOUR = 60 * 60_000
const listeners = new Set<() => void>()
let waiting: ServiceWorker | null = null
let midRound = false
/** The server's protocol, when it is newer than this page. */
let serverAhead = 0
const RELOADED_FOR = 'imposter-reloaded-for-protocol'

const changed = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** A newer version is saved and ready, or the server has moved on, and nobody is in the middle of a round. */
export const useUpdateReady = () => useSyncExternalStore(subscribe, () => (waiting !== null || serverAhead > 0) && !midRound, () => false)

/** The game says when a round is on, so an update never interrupts one. */
export function setMidRound(on: boolean): void {
  midRound = on
  changed()
}

/** Asks once per server version: the website can be a few minutes behind the server. */
export function noteServerProtocol(said: unknown): void {
  if (typeof said !== 'number' || said <= PROTOCOL || said === serverAhead) return
  try {
    if (sessionStorage.getItem(RELOADED_FOR) === String(said)) return
  } catch {
    return
  }
  serverAhead = said
  changed()
}

export function takeUpdate(): void {
  if (serverAhead) sessionStorage.setItem(RELOADED_FOR, String(serverAhead))
  if (!waiting) {
    if (serverAhead) window.location.reload()
    return
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
  waiting.postMessage({ type: 'TAKE_OVER' })
}

const versionOf = (worker: ServiceWorker) =>
  new Promise<string>((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = (e) => resolve(String(e.data))
    worker.postMessage({ type: 'VERSION' }, [port2])
  })

async function onNewWorker(worker: ServiceWorker): Promise<void> {
  // The page itself always comes fresh, so after a reload it can already be the new version.
  if ((await versionOf(worker)).startsWith(`${__RELEASE__}-`)) worker.postMessage({ type: 'TAKE_OVER' })
  else {
    waiting = worker
    changed()
  }
}

/** Saves the game for opening offline. Not in Discord, which needs internet anyway, and not for people saving data. */
export function startOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || isDiscordActivity() || thisDevice().saveData) return
  const start = async () => {
    const reg = await navigator.serviceWorker.register('/sw.js')
    const watch = (worker: ServiceWorker | null) => {
      worker?.addEventListener('statechange', () => {
        // Without a controller this is the first visit, not an update.
        if (worker.state === 'installed' && navigator.serviceWorker.controller) void onNewWorker(worker)
      })
    }
    if (reg.waiting && navigator.serviceWorker.controller) void onNewWorker(reg.waiting)
    watch(reg.installing)
    reg.addEventListener('updatefound', () => watch(reg.installing))

    void navigator.serviceWorker.ready.then(({ active }) =>
      active?.postMessage({ type: 'KEEP', urls: performance.getEntriesByType('resource').map((r) => r.name) })
    )
    let looked = Date.now()
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - looked < HOUR) return
      looked = Date.now()
      void reg.update().catch(() => {})
    })
  }
  // After the page has settled, so saving files never slows the first look.
  const later = () => window.setTimeout(() => void start().catch(() => {}), 4000)
  if (document.readyState === 'complete') later()
  else window.addEventListener('load', later, { once: true })
}

const online = {
  subscribe(l: () => void) {
    window.addEventListener('online', l)
    window.addEventListener('offline', l)
    return () => {
      window.removeEventListener('online', l)
      window.removeEventListener('offline', l)
    }
  },
}
/** False only when the device itself knows it has no internet. */
export const useOnline = () => useSyncExternalStore(online.subscribe, () => navigator.onLine, () => true)
