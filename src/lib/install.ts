import { useSyncExternalStore } from 'react'

import { isDiscordActivity } from './discord-context.ts'

/** Chrome, Edge and Samsung Internet hand over their own install question. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const KEY = 'imposter_install'
const listeners = new Set<() => void>()
let question: InstallEvent | null = null
let answered = false

const changed = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** iPhones and iPads only install by hand. An iPad says it is a Mac, but with a touch screen. */
export const isApplePhone = (userAgent: string, touchPoints: number): boolean =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)

function way(): 'ask' | 'by-hand' | null {
  if (answered || isDiscordActivity()) return null
  const nav = navigator as Navigator & { standalone?: boolean }
  if (nav.standalone || window.matchMedia('(display-mode: standalone)').matches) return null
  if (question) return 'ask'
  return isApplePhone(nav.userAgent, nav.maxTouchPoints) ? 'by-hand' : null
}

/** How this browser can put the game on the home screen, or null when it cannot, has, or was told no. */
export const useInstallWay = () => useSyncExternalStore(subscribe, way, () => null)

/** Asked once, ever. */
export function closeInstall(): void {
  answered = true
  try {
    localStorage.setItem(KEY, 'answered')
  } catch {
    /* private mode */
  }
  changed()
}

export async function askInstall(): Promise<void> {
  const asked = question
  question = null
  await asked?.prompt()
  await asked?.userChoice
  closeInstall()
}

/** The browser asks early, so listen from the start and keep its question for after a game. */
export function initInstall(): void {
  try {
    answered = localStorage.getItem(KEY) !== null
  } catch {
    /* private mode */
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    question = e as InstallEvent
    changed()
  })
  window.addEventListener('appinstalled', closeInstall)
}
