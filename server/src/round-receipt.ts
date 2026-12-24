/**
 * Signed round results. The room is the only party that knows what really
 * happened, so it signs one receipt per player at reveal. The browser passes it
 * on unread, and the database (`record_verified_round`) checks the signature.
 */
export type RoundResult = {
  receipt_id: string
  /** Unix seconds. */
  issued_at: number
  user_id: string
  party_room_id: string
  round_index: number
  winner: 'crew' | 'imposter'
  was_imposter: boolean
  voted_for: string | null
  reveal_reason: string | null
  was_host: boolean
  player_count: number
  word_pack_id: string
  clue_cycle: number
  max_clue_rounds: number
  write_seconds: number
  vote_was_skip: boolean
  imposter_player_id: string | null
  imposter_display_name: string | null
  voted_target_name: string | null
  room_crew_wins: number
  room_imposter_wins: number
  room_rounds_completed: number
}

export type RoundReceipt = { payload: string; signature: string }

export async function signRoundResults(
  results: RoundResult[],
  secret: string
): Promise<Map<string, RoundReceipt>> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const receipts = new Map<string, RoundReceipt>()
  for (const result of results) {
    const payload = JSON.stringify(result)
    const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)))
    const signature = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    receipts.set(result.user_id, { payload, signature })
  }
  return receipts
}
