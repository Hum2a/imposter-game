import { useSyncExternalStore } from 'react'

/** Must match `REACTIONS` in server/src/game-rules.ts. A fixed set, so nothing rude can be sent. */
export const EMOJI = { laugh: '😂', shock: '😱', think: '🤔', eyes: '👀', clap: '👏', liar: '🤥' } as const
export const QUIPS = ['nice', 'sure', 'bold', 'oops'] as const
export const REACTIONS = [...(Object.keys(EMOJI) as (keyof typeof EMOJI)[]), ...QUIPS] as const
export type Reaction = (typeof REACTIONS)[number]

/** How long one stays over a card. */
export const SHOWN_MS = 2_600
/** Between sends. Slower than the room's own limit, so a send is never quietly dropped. */
export const COOLDOWN_MS = 1_600

export const isReaction = (v: unknown): v is Reaction => (REACTIONS as readonly unknown[]).includes(v)

export type Shown = { playerId: string; reaction: Reaction; key: number }

const MUTED_KEY = 'imposter_reactions_muted'
let shown: readonly Shown[] = []
let muted: boolean | null = null
let nextKey = 1
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())

/** A new one from the same player takes the place of the last. */
export function showReaction(playerId: string, reaction: Reaction): void {
  if (reactionsMuted()) return
  const mine: Shown = { playerId, reaction, key: nextKey++ }
  shown = [...shown.filter((s) => s.playerId !== playerId), mine]
  tell()
  setTimeout(() => {
    if (!shown.includes(mine)) return
    shown = shown.filter((s) => s !== mine)
    tell()
  }, SHOWN_MS)
}

export const reactionsShown = () => shown

export function reactionsMuted(): boolean {
  if (muted === null) {
    try {
      muted = localStorage.getItem(MUTED_KEY) === '1'
    } catch {
      muted = false
    }
  }
  return muted
}

export function muteReactions(on: boolean): void {
  muted = on
  if (on) shown = []
  try {
    localStorage.setItem(MUTED_KEY, on ? '1' : '0')
  } catch {
    /* private mode */
  }
  tell()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useReactions = () => useSyncExternalStore(subscribe, reactionsShown)
export const useReactionsMuted = () => useSyncExternalStore(subscribe, reactionsMuted)
