import { getSignedInSupabase } from '@/lib/supabase-client'
import { recordPlayerUsageEvent, USAGE_EVENT_ROUND_RECORDED } from '@/lib/player-usage-events'
import type { RevealReason, RoundReceipt } from '@/types/game'

/** End game restarts the round number, so the room's running total keeps rounds apart. */
function storageKey(partyRoomId: string, roundIndex: number, completed: number): string {
  return `imposter:round_saved:${partyRoomId}:${roundIndex}:${completed}`
}

export type PlayerRoundRow = {
  id: string
  created_at: string
  round_index: number
  winner: string
  was_imposter: boolean
  voted_for: string | null
  party_room_id: string | null
  reveal_reason: string | null
  was_host: boolean | null
  player_count: number | null
  word_pack_id: string | null
  clue_cycle: number | null
  max_clue_rounds: number | null
  write_seconds: number | null
  vote_was_skip: boolean | null
  imposter_player_id: string | null
  imposter_display_name: string | null
  voted_target_name: string | null
  room_crew_wins: number | null
  room_imposter_wins: number | null
  room_rounds_completed: number | null
  /** Missing until migration 011 is applied. */
  verified?: boolean
}

/** Rounds being saved now; the reveal effect can run again before the first save ends. */
const inFlight = new Set<string>()

/** After reveal: one insert per room+round per tab (sessionStorage dedupe). */
export async function recordPlayerRoundIfNeeded(opts: {
  /** Signed by the room; null when the server has no signing secret. */
  receipt: RoundReceipt | null
  partyRoomId: string
  roundIndex: number
  winner: 'crew' | 'imposter' | null
  wasImposter: boolean
  votedFor: string | null
  revealReason: RevealReason
  wasHost: boolean
  playerCount: number
  wordPackId: string
  clueCycle: number
  maxClueRounds: number
  writeSeconds: number
  voteWasSkip: boolean
  imposterPlayerId: string | null
  imposterDisplayName: string | null
  votedTargetName: string | null
  roomCrewWins: number
  roomImposterWins: number
  roomRoundsCompleted: number
}): Promise<void> {
  const supabase = await getSignedInSupabase()
  if (!supabase) return

  const { data: sessionData } = await supabase.auth.getSession()
  const uid = sessionData.session?.user?.id
  if (!uid) return

  const saveKey = storageKey(opts.partyRoomId, opts.roundIndex, opts.roomRoundsCompleted)
  if (inFlight.has(saveKey)) return
  try {
    if (sessionStorage.getItem(saveKey)) return
  } catch {
    /* private mode */
  }
  inFlight.add(saveKey)

  const winner =
    opts.winner === 'crew' || opts.winner === 'imposter' ? opts.winner : 'none'
  const roomKey = opts.partyRoomId.slice(0, 120)
  const revealReason =
    opts.revealReason === 'wrong_accusation' ||
    opts.revealReason === 'caught_imposter' ||
    opts.revealReason === 'imposter_stole'
      ? opts.revealReason
      : null

  const packId = opts.wordPackId.trim().slice(0, 120) || null

  let verified = false
  if (opts.receipt) {
    const { data } = await supabase.rpc('record_verified_round', {
      p_payload: opts.receipt.payload,
      p_signature: opts.receipt.signature,
    })
    verified = data === true
  }

  const { error } = verified ? { error: null } : await supabase.from('player_rounds').insert({
    user_id: uid,
    round_index: opts.roundIndex,
    winner,
    was_imposter: opts.wasImposter,
    voted_for: opts.votedFor,
    party_room_id: roomKey,
    reveal_reason: revealReason,
    was_host: opts.wasHost,
    player_count: opts.playerCount,
    word_pack_id: packId,
    clue_cycle: opts.clueCycle,
    max_clue_rounds: opts.maxClueRounds,
    write_seconds: opts.writeSeconds,
    vote_was_skip: opts.voteWasSkip,
    imposter_player_id: opts.imposterPlayerId,
    imposter_display_name: opts.imposterDisplayName,
    voted_target_name: opts.votedTargetName,
    room_crew_wins: opts.roomCrewWins,
    room_imposter_wins: opts.roomImposterWins,
    room_rounds_completed: opts.roomRoundsCompleted,
  })

  if (error) {
    console.warn('[player_rounds]', error.message)
    inFlight.delete(saveKey)
    return
  }

  void recordPlayerUsageEvent(USAGE_EVENT_ROUND_RECORDED, {
    round_index: opts.roundIndex,
    winner,
    was_imposter: opts.wasImposter,
    party_room_id: roomKey,
  })

  try {
    sessionStorage.setItem(saveKey, '1')
  } catch {
    /* ignore */
  }
}

export async function fetchRecentPlayerRounds(limit: number): Promise<PlayerRoundRow[]> {
  const { rows } = await fetchPlayerRoundsPage({ limit, offset: 0 })
  return rows
}

export async function fetchPlayerRoundsPage(opts: {
  limit: number
  offset: number
}): Promise<{ rows: PlayerRoundRow[]; hasMore: boolean }> {
  const supabase = await getSignedInSupabase()
  if (!supabase) return { rows: [], hasMore: false }

  const { data: sessionData } = await supabase.auth.getSession()
  const uid = sessionData.session?.user?.id
  if (!uid) return { rows: [], hasMore: false }

  const fetchLimit = opts.limit + 1
  const { data, error } = await supabase
    .from('player_rounds')
    // All columns: naming `verified` would fail on a database without migration 011.
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .range(opts.offset, opts.offset + fetchLimit - 1)

  if (error) {
    console.warn('[player_rounds]', error.message)
    // Not "no rounds": the player would think their history is gone.
    throw error
  }

  const raw = (data ?? []) as PlayerRoundRow[]
  const hasMore = raw.length > opts.limit
  const rows = hasMore ? raw.slice(0, opts.limit) : raw
  return { rows, hasMore }
}
