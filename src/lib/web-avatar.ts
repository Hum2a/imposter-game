import { isWebAvatarId, webAvatarTokenFromPresetId } from '@/data/avatar-presets'
import { randomSuspect, suspectToken } from '@/lib/suspect-avatar'

const STORAGE_KEY = 'imposter-web-avatar-preset'
const SOURCE_KEY = 'imposter-web-avatar-source'

export type WebAvatarSource = 'preset' | 'provider'

/** Whether the player chose emoji presets or their Discord profile image (web + Supabase Discord). */
export function readWebAvatarSource(): WebAvatarSource {
  try {
    if (localStorage.getItem(SOURCE_KEY) === 'provider') return 'provider'
  } catch {
    /* */
  }
  return 'preset'
}

export function writeWebAvatarSource(source: WebAvatarSource): void {
  try {
    localStorage.setItem(SOURCE_KEY, source)
  } catch {
    /* */
  }
}

/** First-time players get a random suspect, which is then theirs until they change it. */
export function readWebAvatarPresetId(): string {
  try {
    const v = localStorage.getItem(STORAGE_KEY)?.trim()
    if (isWebAvatarId(v)) return v
  } catch {
    /* private mode */
  }
  const fresh = suspectToken(randomSuspect())
  writeWebAvatarPresetId(fresh)
  return fresh
}

export function writeWebAvatarPresetId(id: string): void {
  if (!isWebAvatarId(id)) return
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    /* */
  }
}

/** Value for `DiscordAuthSession.user.avatar` when using a preset. */
export function webAvatarTokenForStoredPreset(): string {
  return webAvatarTokenFromPresetId(readWebAvatarPresetId())
}
