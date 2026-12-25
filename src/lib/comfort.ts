import { useSyncExternalStore } from 'react'

import { isWeak, thisDevice } from './device.ts'
import { isOff, subscribeToFlags } from './flags.ts'

/** `full`: everything. `reduced`: no sparks, confetti or glow, but cards still turn. `minimal`: nothing moves. */
export const MOTIONS = ['full', 'reduced', 'minimal'] as const
export type Motion = (typeof MOTIONS)[number]
export const TEXT_SIZES = [100, 115, 130, 150] as const
export type TextSize = (typeof TEXT_SIZES)[number]
export const FONTS = ['table', 'plain', 'dyslexic'] as const
export type Font = (typeof FONTS)[number]

export type Comfort = {
  /** Null follows the device. */
  motion: Motion | null
  text: TextSize
  spacing: boolean
  font: Font
}

const KEY = 'imposter_comfort'

export function parseComfort(saved: string | null): Comfort {
  let s: Partial<Record<keyof Comfort, unknown>> = {}
  try {
    s = (JSON.parse(saved ?? '{}') ?? {}) as typeof s
  } catch {
    /* damaged: start again */
  }
  return {
    motion: MOTIONS.find((m) => m === s.motion) ?? null,
    text: TEXT_SIZES.find((x) => x === s.text) ?? 100,
    spacing: s.spacing === true,
    font: FONTS.find((f) => f === s.font) ?? 'table',
  }
}

/** A device set to less motion gets none, and one that struggles gets no decoration, unless the player chooses otherwise. */
export const motionFor = (chosen: Motion | null, deviceCalm: boolean, deviceWeak = false): Motion =>
  chosen ?? (deviceCalm ? 'minimal' : deviceWeak ? 'reduced' : 'full')

function read(): Comfort {
  try {
    return parseComfort(localStorage.getItem(KEY))
  } catch {
    return parseComfort(null)
  }
}

const calmQuery = () => (typeof window === 'undefined' ? null : (window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null))

let current: Comfort | null = null
let weak = false
const listeners = new Set<() => void>()
const tell = () => {
  apply()
  for (const listener of listeners) listener()
}

export const comfort = (): Comfort => (current ??= read())
export const motionLevel = (): Motion => {
  const level = motionFor(comfort().motion, calmQuery()?.matches ?? false, weak)
  return level === 'full' && isOff('effects') ? 'reduced' : level
}
/** Nothing should move. */
export const isStill = () => motionLevel() === 'minimal'
/** Leave out decoration: sparks, confetti, glows, magnets. */
export const isPlain = () => motionLevel() !== 'full'

/** The page's own attributes; `src/index.css` does the rest. */
function apply(): void {
  const { text, spacing, font } = comfort()
  const html = document.documentElement
  html.dataset.motion = motionLevel()
  html.dataset.spacing = spacing ? 'wide' : 'normal'
  html.dataset.font = font
  // Bigger, wider letters: buttons and labels may take two lines.
  html.toggleAttribute('data-roomy', text > 100 || spacing || font === 'dyslexic')
  html.style.setProperty('--text-scale', String(text / 100))
}

export function setComfort(change: Partial<Comfort>): void {
  current = { ...comfort(), ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    /* private mode */
  }
  tell()
}

/** The game is stuttering here: leave out the decoration, unless the player asked for it. */
export function calmForDevice(): void {
  weak = true
  tell()
}

/** Call once, before the first screen. */
export function initComfort(): void {
  weak = isWeak(thisDevice())
  apply()
  calmQuery()?.addEventListener('change', tell)
  subscribeToFlags(tell)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useComfort = () => useSyncExternalStore(subscribe, comfort)
export const useMotionLevel = () => useSyncExternalStore(subscribe, motionLevel)
/** True when the calm is our doing, not the player's. */
export const useCalmedForDevice = () =>
  useSyncExternalStore(subscribe, () => weak && comfort().motion === null && motionLevel() === 'reduced')
export const useStill = () => useMotionLevel() === 'minimal'
export const usePlain = () => useMotionLevel() !== 'full'
