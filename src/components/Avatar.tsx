import { useState } from 'react'

import { faceName } from '@/lib/motion'
import { presetEmojiFromAvatarToken } from '@/data/avatar-presets'
import { SuspectAvatar } from '@/components/SuspectAvatar'
import { parseSuspect, suspectFor } from '@/lib/suspect-avatar'
import { discordLinkedAvatarUrl, isDiscordPictureHash, parseDiscordLinkedAvatar } from '@/lib/discord-avatar-token'

export type AvatarSubject = {
  id: string
  name: string
  avatar?: string | null
}

type AvatarProps = {
  user: AvatarSubject
  size?: number
  className?: string
  /** Travels to its next place when the phase changes. At most one per player on a screen. */
  glide?: boolean
}

/**
 * Discord CDN avatars can fail to load in the Activity iframe (CORS / embedding).
 * Fall back to a suspect drawn from the player's id.
 */
export function Avatar({ user, size = 40, className = '', glide = false }: AvatarProps) {
  const travel = glide ? { viewTransitionName: faceName(user.id), viewTransitionClass: 'face' } : undefined
  const [errored, setErrored] = useState(false)

  const presetEmoji = presetEmojiFromAvatarToken(user.avatar)
  const suspect = parseSuspect(user.avatar)
  const linked = parseDiscordLinkedAvatar(user.avatar)
  const px = Math.min(256, Math.max(64, size * 2))

  const url =
    !presetEmoji &&
    !suspect &&
    !errored
      ? linked
        ? discordLinkedAvatarUrl(linked.snowflake, linked.hash, px)
        : user.avatar && isDiscordPictureHash(user.avatar) && /^\d{5,32}$/.test(user.id)
          ? discordLinkedAvatarUrl(user.id, user.avatar, px)
          : null
      : null

  if (presetEmoji) {
    return (
      <div
        className={`grid shrink-0 place-items-center rounded-full bg-primary/15 text-lg leading-none ${className}`}
        style={{ ...travel, width: `${size / 16}rem`, height: `${size / 16}rem`, fontSize: `${Math.max(14, size * 0.45) / 16}rem` }}
        aria-hidden
      >
        {presetEmoji}
      </div>
    )
  }

  if (!url) {
    return <SuspectAvatar suspect={suspect ?? suspectFor(user.id)} size={size} className={className} style={travel} />
  }

  return (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      // Grows with the letters: bigger on a television, or when the player asked for bigger text.
      style={{ width: `${size / 16}rem`, height: `${size / 16}rem` }}
      className={`shrink-0 rounded-full object-cover ${className}`}
      onError={() => setErrored(true)}
    />
  )
}
