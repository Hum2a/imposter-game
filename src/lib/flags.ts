import { useSyncExternalStore } from 'react'

import { gameServerUrl } from './room-preview.ts'

/** The same list as `FLAGS` in server/src/flags.ts. What each one does: docs/FLAGS.md. */
export const FLAGS = ['effects', 'public_tables', 'friends', 'analytics', 'replays', 'special_modes'] as const
export type Flag = (typeof FLAGS)[number]
export type ServerStatus = { release: string; protocol: number; off: Flag[] }

const KEY = 'imposter_flags_off'
const listeners = new Set<() => void>()

const known = (names: unknown): Flag[] => (Array.isArray(names) ? FLAGS.filter((f) => names.includes(f)) : [])

/** Starts from the last visit's answer, so something that breaks the page at once can still be off in time. */
export function savedFlags(saved: string | null): Flag[] {
  try {
    return known(JSON.parse(saved ?? '[]'))
  } catch {
    return []
  }
}

function read(): Flag[] {
  try {
    return savedFlags(localStorage.getItem(KEY))
  } catch {
    return []
  }
}

let off: Flag[] | null = null
const current = (): Flag[] => (off ??= read())
export const isOff = (flag: Flag) => current().includes(flag)

export const subscribeToFlags = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useIsOff = (flag: Flag) => useSyncExternalStore(subscribeToFlags, () => isOff(flag))

/** Discord only lets the page talk to its own address, where `/party` leads to the game server. */
const endpoint = () =>
  window.location.hostname.endsWith('.discordsays.com') ? '/party/status' : gameServerUrl() && `${gameServerUrl()}/status`

/** Null when the game server does not answer. */
export async function fetchStatus(): Promise<ServerStatus | null> {
  const url = endpoint()
  if (!url) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5_000) })
    const body = res.ok ? ((await res.json()) as Record<string, unknown>) : null
    if (body?.ok !== true) return null
    return { release: String(body.release), protocol: Number(body.protocol), off: known(body.off) }
  } catch {
    return null
  }
}

/** Call once. Without an answer everything stays as it was. */
export async function initFlags(): Promise<void> {
  const status = await fetchStatus()
  if (!status || status.off.join() === current().join()) return
  off = status.off
  try {
    localStorage.setItem(KEY, JSON.stringify(off))
  } catch {
    /* private mode */
  }
  listeners.forEach((l) => l())
}
