import { useEffect } from 'react'

import { addRecentRoom } from '@/lib/recent-rooms'
import { displayInviteCodeFromPartyRoomId } from '@/lib/party-room'
import type { GameState } from '@/types/game'

/** Keeps web lobbies for "Recent tables" once there is someone to come back to. */
export function useRememberRoom(
  partyRoomId: string | null | undefined,
  gameState: GameState | null,
  myId: string | undefined
) {
  const code = partyRoomId?.startsWith('lobby-') ? displayInviteCodeFromPartyRoomId(partyRoomId) : null
  const company =
    gameState && myId && gameState.players[myId]
      ? Object.values(gameState.players).filter((p) => !p.isBot).length > 1
      : false
  useEffect(() => {
    if (code && company) addRecentRoom(code)
  }, [code, company])
}
