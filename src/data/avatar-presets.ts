import { parseSuspect } from '../lib/suspect-avatar.ts'

/** Curated emoji avatars (web / guest). Stored on the wire as `p:${id}`. */
export type AvatarPreset = { id: string; emoji: string }

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'tomato', emoji: '🍅' },
  { id: 'fox', emoji: '🦊' },
  { id: 'robot', emoji: '🤖' },
  { id: 'alien', emoji: '👽' },
  { id: 'ghost', emoji: '👻' },
  { id: 'wizard', emoji: '🧙' },
  { id: 'ninja', emoji: '🥷' },
  { id: 'detective', emoji: '🕵️' },
  { id: 'crown', emoji: '👑' },
  { id: 'rocket', emoji: '🚀' },
  { id: 'moon', emoji: '🌙' },
  { id: 'star', emoji: '⭐' },
]

/** What a web player can pick: the id of an emoji, or a suspect token (`s:20314`). */
export function isWebAvatarId(id: string | null | undefined): id is string {
  return getAvatarPresetById(id ?? '') !== undefined || parseSuspect(id) !== null
}

export function getAvatarPresetById(id: string): AvatarPreset | undefined {
  return AVATAR_PRESETS.find((p) => p.id === id)
}

/** `p:fox` → preset or undefined if not a preset token. */
export function presetEmojiFromAvatarToken(avatar: string | null | undefined): string | null {
  if (!avatar?.startsWith('p:')) return null
  const id = avatar.slice(2)
  return getAvatarPresetById(id)?.emoji ?? null
}

export function webAvatarTokenFromPresetId(id: string): string {
  return parseSuspect(id) ? id : `p:${id}`
}
