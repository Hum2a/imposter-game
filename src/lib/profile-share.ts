import { factFromRow, readFacts, type RoundFact } from './player-record'
import type { PlayerRoundRow } from './record-player-round'
import { getSignedInSupabase, getSupabase } from './supabase-client'

export type SharedProfile = { name: string; avatar: string; rounds: RoundFact[] }

export const profileUrl = (shareId: string) => `${window.location.origin}/player/${shareId}`

/** The id in `/player/<id>`, or null when it is not one. */
export function shareIdFromPath(pathname: string): string | null {
  const id = /^\/player\/([0-9a-f-]{36})\/?$/i.exec(pathname)?.[1]
  return id ? id.toLowerCase() : null
}

/** This account's rounds, oldest first. Null when nobody is signed in or they cannot be read. */
export async function cloudRounds(): Promise<RoundFact[] | null> {
  const supabase = await getSignedInSupabase()
  if (!supabase) return null
  const { data: session } = await supabase.auth.getSession()
  const uid = session.session?.user?.id
  if (!uid) return null
  const { data, error } = await supabase
    .from('player_rounds')
    .select(
      'winner, was_imposter, voted_for, vote_was_skip, imposter_player_id, imposter_display_name, voted_target_name, player_count, reveal_reason, was_host, word_pack_id'
    )
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(1000)
  if (error) return null
  return (data as PlayerRoundRow[]).map(factFromRow).reverse()
}

/** The link this account shares, or null while it is private. Also freshens its picture. Throws when it cannot be read. */
export async function mySharedProfile(avatar: string): Promise<string | null> {
  const { data, error } = await (await getSupabase())!.rpc('my_shared_profile', { p_avatar: avatar })
  if (error) throw error
  return (data as string | null) ?? null
}

/** Turning it off kills the old link for good. */
export async function setProfileShared(on: boolean, avatar: string): Promise<string | null> {
  const { data, error } = await (await getSupabase())!.rpc('set_profile_shared', { p_on: on, p_avatar: avatar })
  if (error) throw error
  return (data as string | null) ?? null
}

/** Null when there is no such profile, or it is private again. */
export async function fetchSharedProfile(shareId: string): Promise<SharedProfile | null> {
  const supabase = await getSupabase()
  if (!supabase) return null
  const { data, error } = await supabase.rpc('get_shared_profile', { p_share: shareId })
  if (error) throw error
  if (!data) return null
  const { name, avatar, rounds } = data as Record<string, unknown>
  return {
    name: typeof name === 'string' ? name : '',
    avatar: typeof avatar === 'string' ? avatar : '',
    rounds: readFacts(rounds),
  }
}
