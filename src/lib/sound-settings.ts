import { useSyncExternalStore } from 'react'

export const BUZZ_LEVELS = ['off', 'subtle', 'strong'] as const
export type BuzzLevel = (typeof BUZZ_LEVELS)[number]

export type SoundSettings = {
  /** The one mute switch. Off until somebody turns it on. */
  on: boolean
  /** 0 to 1. */
  music: number
  /** 0 to 1. */
  effects: number
  buzz: BuzzLevel
}

const KEY = 'imposter_sound'
/** The single on/off switch that came before this. */
const OLD_KEY = 'imposter_sfx_enabled'

const volume = (v: unknown, fallback: number) =>
  typeof v === 'number' && v >= 0 && v <= 1 ? v : fallback

/** `calm`: this player asked their device for less motion, so it does not buzz unless they choose it. */
export function parseSoundSettings(saved: string | null, old: string | null, calm: boolean): SoundSettings {
  let s: Partial<Record<keyof SoundSettings, unknown>> = {}
  try {
    s = (JSON.parse(saved ?? '{}') ?? {}) as typeof s
  } catch {
    /* damaged: start again */
  }
  return {
    on: typeof s.on === 'boolean' ? s.on : old === '1',
    music: volume(s.music, 0.4),
    effects: volume(s.effects, 0.8),
    buzz: BUZZ_LEVELS.find((level) => level === s.buzz) ?? (calm ? 'off' : 'subtle'),
  }
}

function read(): SoundSettings {
  const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    return parseSoundSettings(localStorage.getItem(KEY), localStorage.getItem(OLD_KEY), calm)
  } catch {
    return parseSoundSettings(null, null, calm)
  }
}

let current: SoundSettings | null = null
const listeners = new Set<() => void>()

export const soundSettings = (): SoundSettings => (current ??= read())

export function setSoundSettings(change: Partial<SoundSettings>): void {
  current = { ...soundSettings(), ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    /* private mode */
  }
  for (const listener of listeners) listener()
}

export function onSoundSettings(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useSoundSettings = () => useSyncExternalStore(onSoundSettings, soundSettings)
