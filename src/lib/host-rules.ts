import { PRESETS } from '../data/presets'
import type { ClientMessage, GameSettings } from '../types/game'

const KEY = 'imposter-host-rules'

/** Remember the rules this browser last hosted with. */
export function saveHostRules(settings: GameSettings): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    /* private mode */
  }
}

/** The host changed a rule: tell the table, and remember it for next time. */
export function sendRules(settings: GameSettings, patch: Partial<GameSettings>, send: (msg: ClientMessage) => void, onSent?: () => void): void {
  onSent?.()
  saveHostRules({ ...settings, ...patch })
  send({ type: 'SET_GAME_SETTINGS', ...patch })
}

/** Saved rules, or null. Unknown or mistyped values fall back to Classic; the room checks ranges. */
export function loadHostRules(): GameSettings | null {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return null
    const saved = raw as Record<string, unknown>
    return Object.fromEntries(
      Object.entries(PRESETS.classic).map(([key, fallback]) => [
        key,
        typeof saved[key] === typeof fallback ? saved[key] : fallback,
      ])
    ) as unknown as GameSettings
  } catch {
    return null
  }
}
