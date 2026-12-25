/**
 * Friends client API (MUD-279). All reads/writes go through the
 * security-definer RPCs in supabase/migrations/010_friends.sql, which
 * enforce RLS-equivalent privacy, blocks and rate limits server-side.
 * The migration must be applied to the Supabase project before these
 * calls succeed; until then they surface FRIENDS_UNAVAILABLE.
 */
import { getSupabase } from './supabase-client'

export interface Friend {
  userId: string
  displayName: string
  avatar: string
  online: boolean
  currentLobbyCode: string | null
}

export interface FriendRequest {
  fromUser: string
  toUser: string
  direction: 'incoming' | 'outgoing'
  displayName: string
  avatar: string
  createdAt: string
}

export interface FriendCandidate {
  userId: string
  displayName: string
  avatar: string
}

export interface LobbyInvite {
  id: string
  fromUser: string
  displayName: string
  lobbyCode: string
  expiresAt: string
}

export type FriendsErrorCode =
  | 'FRIENDS_SIGN_IN_REQUIRED'
  | 'FRIENDS_RATE_LIMITED'
  | 'FRIENDS_DECLINE_COOLDOWN'
  | 'FRIENDS_USER_NOT_FOUND'
  | 'FRIENDS_NOT_FRIENDS'
  | 'FRIENDS_UNAVAILABLE'
  | 'FRIENDS_INVALID_TARGET'
  | 'FRIENDS_REQUEST_NOT_FOUND'

export class FriendsError extends Error {
  code: FriendsErrorCode
  constructor(code: FriendsErrorCode) {
    super(code)
    this.code = code
  }
}

function toFriendsError(error: { message?: string } | null): FriendsError {
  const message = error?.message ?? ''
  const known: FriendsErrorCode[] = [
    'FRIENDS_SIGN_IN_REQUIRED',
    'FRIENDS_RATE_LIMITED',
    'FRIENDS_DECLINE_COOLDOWN',
    'FRIENDS_USER_NOT_FOUND',
    'FRIENDS_NOT_FRIENDS',
    'FRIENDS_INVALID_TARGET',
    'FRIENDS_REQUEST_NOT_FOUND',
  ]
  for (const code of known) {
    if (message.includes(code)) return new FriendsError(code)
  }
  // Includes "function does not exist" before the migration is applied,
  // and the deliberately generic blocked response.
  return new FriendsError('FRIENDS_UNAVAILABLE')
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const supabase = await getSupabase()
  if (!supabase) throw new FriendsError('FRIENDS_UNAVAILABLE')
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw toFriendsError(error)
  return data as T
}

export async function listFriends(): Promise<Friend[]> {
  const rows = await rpc<
    {
      user_id: string
      display_name: string
      avatar: string
      online: boolean
      current_lobby_code: string | null
    }[]
  >('list_friends')
  return (rows ?? []).map((r) => ({
    userId: r.user_id,
    displayName: r.display_name,
    avatar: r.avatar,
    online: r.online,
    currentLobbyCode: r.current_lobby_code,
  }))
}

export async function listFriendRequests(): Promise<FriendRequest[]> {
  const rows = await rpc<
    {
      from_user: string
      to_user: string
      direction: 'incoming' | 'outgoing'
      display_name: string
      avatar: string
      created_at: string
    }[]
  >('list_friend_requests')
  return (rows ?? []).map((r) => ({
    fromUser: r.from_user,
    toUser: r.to_user,
    direction: r.direction,
    displayName: r.display_name,
    avatar: r.avatar,
    createdAt: r.created_at,
  }))
}

export async function findFriendCandidate(
  exactDisplayName: string
): Promise<FriendCandidate[]> {
  const rows = await rpc<{ user_id: string; display_name: string; avatar: string }[]>(
    'find_friend_candidate',
    { exact_display_name: exactDisplayName }
  )
  return (rows ?? []).map((r) => ({
    userId: r.user_id,
    displayName: r.display_name,
    avatar: r.avatar,
  }))
}

/** Returns 'pending', or 'accepted' for mutual intent / already friends. */
export async function sendFriendRequest(targetUser: string): Promise<string> {
  return rpc<string>('send_friend_request', { target_user: targetUser })
}

export async function respondFriendRequest(
  fromUser: string,
  accept: boolean
): Promise<string> {
  return rpc<string>('respond_friend_request', {
    from_user_id: fromUser,
    accept,
  })
}

export async function removeFriend(otherUser: string): Promise<void> {
  await rpc('remove_friend', { other_user: otherUser })
}

export async function blockUser(otherUser: string): Promise<void> {
  await rpc('block_user', { other_user: otherUser })
}

export async function unblockUser(otherUser: string): Promise<void> {
  await rpc('unblock_user', { other_user: otherUser })
}

export async function listBlocks(): Promise<FriendCandidate[]> {
  const rows = await rpc<{ user_id: string; display_name: string; avatar: string }[]>(
    'list_blocks'
  )
  return (rows ?? []).map((r) => ({
    userId: r.user_id,
    displayName: r.display_name,
    avatar: r.avatar,
  }))
}

export async function sendLobbyInvite(targetUser: string, lobbyCode: string): Promise<void> {
  await rpc('send_lobby_invite', { target_user: targetUser, code: lobbyCode })
}

export async function listLobbyInvites(): Promise<LobbyInvite[]> {
  const rows = await rpc<
    {
      id: string
      from_user: string
      display_name: string
      lobby_code: string
      expires_at: string
    }[]
  >('list_lobby_invites')
  return (rows ?? []).map((r) => ({
    id: r.id,
    fromUser: r.from_user,
    displayName: r.display_name,
    lobbyCode: r.lobby_code,
    expiresAt: r.expires_at,
  }))
}

export async function heartbeatPresence(
  avatar: string,
  lobbyCode: string | null,
  joinable: boolean
): Promise<void> {
  await rpc('heartbeat_presence', {
    avatar_token: avatar,
    lobby_code: lobbyCode,
    joinable,
  })
}
