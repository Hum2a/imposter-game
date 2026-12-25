import type { DiscordSDK } from '@discord/embedded-app-sdk'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { presenceOf } from '@/lib/discord-presence'
import type { GameState } from '@/types/game'

/** Discord takes a handful of updates every 20 seconds, so quick changes are gathered up. */
const SETTLE_MS = 4_000

/** Keeps the player's Discord status in step with the table. */
export function useDiscordPresence(sdk: DiscordSDK | null, signedIn: boolean, game: GameState | null) {
  const { t } = useTranslation()
  const presence = game ? presenceOf(game, t) : null
  const details = presence?.details
  const state = presence?.state

  useEffect(() => {
    if (!sdk || !signedIn || !details || !state) return
    const timer = setTimeout(() => {
      // Decoration only: without the permission the game carries on.
      sdk.commands.setActivity({ activity: { type: 0, details, state } }).catch(() => {})
    }, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [sdk, signedIn, details, state])
}
