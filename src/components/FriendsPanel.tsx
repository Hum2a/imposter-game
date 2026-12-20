import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from './Avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  blockUser,
  findFriendCandidate,
  FriendsError,
  heartbeatPresence,
  listBlocks,
  listFriendRequests,
  listFriends,
  listLobbyInvites,
  removeFriend,
  respondFriendRequest,
  sendFriendRequest,
  sendLobbyInvite,
  unblockUser,
  type Friend,
  type FriendCandidate,
  type FriendRequest,
  type LobbyInvite,
} from '@/lib/friends'
import { friendsRequireSignIn } from '@/lib/friends-logic'
import { buildWebInviteUrl } from '@/lib/party-room'

export interface FriendsPanelProps {
  identityMode: string
  myUserId: string
  myAvatar: string
  /** Share code of the lobby the user is currently in, if any. */
  currentLobbyCode: string | null
  /** Players in the current lobby, for "Add friend" from the player list. */
  lobbyPlayers: { id: string; name: string; avatar: string }[]
  onJoinLobby?: (code: string) => void
}

/**
 * Friends MVP (MUD-279): request/accept, online + joinable lobby only,
 * remove/block, lobby invites via the existing invite link/code.
 * Server enforcement lives in supabase/migrations/010_friends.sql.
 */
export function FriendsPanel({
  identityMode,
  myUserId,
  myAvatar,
  currentLobbyCode,
  lobbyPlayers,
  onJoinLobby,
}: FriendsPanelProps) {
  const { t } = useTranslation()
  const needsSignIn = friendsRequireSignIn(identityMode)
  const [friends, setFriends] = useState<Friend[]>([])
  const [requests, setRequests] = useState<FriendRequest[]>([])
  const [blocks, setBlocks] = useState<FriendCandidate[]>([])
  const [invites, setInvites] = useState<LobbyInvite[]>([])
  const [candidates, setCandidates] = useState<FriendCandidate[] | null>(null)
  const [searchName, setSearchName] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (needsSignIn) return
    try {
      const [f, r, b, i] = await Promise.all([
        listFriends(),
        listFriendRequests(),
        listBlocks(),
        listLobbyInvites(),
      ])
      setFriends(f)
      setRequests(r)
      setBlocks(b)
      setInvites(i)
    } catch (err) {
      setError(errorText(err, t))
    }
  }, [needsSignIn, t])

  useEffect(() => {
    if (needsSignIn) return
    let cancelled = false
    void (async () => {
      try {
        const [f, r, b, i] = await Promise.all([
          listFriends(),
          listFriendRequests(),
          listBlocks(),
          listLobbyInvites(),
        ])
        if (cancelled) return
        setFriends(f)
        setRequests(r)
        setBlocks(b)
        setInvites(i)
      } catch (err) {
        if (!cancelled) setError(errorText(err, t))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [needsSignIn, t])

  // Presence heartbeat: online = seen within 5 minutes (server-side).
  useEffect(() => {
    if (needsSignIn) return
    const beat = () => {
      void heartbeatPresence(myAvatar, currentLobbyCode, Boolean(currentLobbyCode)).catch(
        () => {
          /* presence is best-effort */
        }
      )
    }
    beat()
    const id = window.setInterval(beat, 60_000)
    return () => window.clearInterval(id)
  }, [needsSignIn, myAvatar, currentLobbyCode])

  const run = async (action: () => Promise<string | void>) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const result = await action()
      if (typeof result === 'string') setNotice(result)
      await refresh()
    } catch (err) {
      setError(errorText(err, t))
    } finally {
      setBusy(false)
    }
  }

  if (needsSignIn) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('friends.title')}</CardTitle>
          <CardDescription>{t('friends.signInPrompt')}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const friendIds = new Set(friends.map((f) => f.userId))
  const outgoingIds = new Set(
    requests.filter((r) => r.direction === 'outgoing').map((r) => r.toUser)
  )
  const incoming = requests.filter((r) => r.direction === 'incoming')
  const outgoing = requests.filter((r) => r.direction === 'outgoing')
  const addableLobbyPlayers = lobbyPlayers.filter(
    (p) => p.id !== myUserId && !friendIds.has(p.id) && !outgoingIds.has(p.id)
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t('friends.title')}</CardTitle>
        <CardDescription>{t('friends.desc')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {notice ? (
          <p className="text-sm font-medium text-primary" role="status">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p className="text-sm font-medium text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        {invites.length > 0 ? (
          <section aria-label={t('friends.invitesTitle')}>
            <h3 className="mb-2 text-sm font-semibold">{t('friends.invitesTitle')}</h3>
            <ul className="space-y-2">
              {invites.map((invite) => (
                <li
                  key={invite.id}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-sm"
                >
                  <span className="font-medium">{invite.displayName}</span>
                  <span className="text-muted-foreground">
                    {t('friends.invitedYou', { code: invite.lobbyCode })}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    className="ml-auto min-h-11"
                    onClick={() => onJoinLobby?.(invite.lobbyCode)}
                  >
                    {t('friends.joinLobby')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-label={t('friends.listTitle')}>
          <h3 className="mb-2 text-sm font-semibold">{t('friends.listTitle')}</h3>
          {friends.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('friends.empty')}</p>
          ) : (
            <ul className="space-y-2">
              {friends.map((friend) => (
                <li
                  key={friend.userId}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-sm"
                >
                  <Avatar
                    user={{ id: friend.userId, name: friend.displayName, avatar: friend.avatar }}
                    size={32}
                  />
                  <span className="font-medium">{friend.displayName}</span>
                  <Badge variant={friend.online ? 'default' : 'outline'}>
                    {friend.online ? t('friends.online') : t('friends.offline')}
                  </Badge>
                  <span className="ml-auto flex flex-wrap gap-1">
                    {friend.currentLobbyCode ? (
                      <a
                        className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-sm font-medium hover:bg-accent"
                        href={buildWebInviteUrl(friend.currentLobbyCode)}
                      >
                        {t('friends.joinLobby')}
                      </a>
                    ) : null}
                    {currentLobbyCode ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-11"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await sendLobbyInvite(friend.userId, currentLobbyCode)
                            return t('friends.inviteSent', { name: friend.displayName })
                          })
                        }
                      >
                        {t('friends.inviteToLobby')}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() => void run(() => removeFriend(friend.userId))}
                    >
                      {t('friends.remove')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="min-h-11 text-destructive"
                      disabled={busy}
                      onClick={() => void run(() => blockUser(friend.userId))}
                    >
                      {t('friends.block')}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {incoming.length > 0 ? (
          <section aria-label={t('friends.requestsTitle')}>
            <h3 className="mb-2 text-sm font-semibold">{t('friends.requestsTitle')}</h3>
            <ul className="space-y-2">
              {incoming.map((req) => (
                <li
                  key={req.fromUser}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-sm"
                >
                  <Avatar
                    user={{ id: req.fromUser, name: req.displayName, avatar: req.avatar }}
                    size={32}
                  />
                  <span className="font-medium">{req.displayName}</span>
                  <span className="ml-auto flex gap-1">
                    <Button
                      type="button"
                      size="sm"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await respondFriendRequest(req.fromUser, true)
                          return t('friends.requestAccepted', { name: req.displayName })
                        })
                      }
                    >
                      {t('friends.accept')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() =>
                        void run(() => respondFriendRequest(req.fromUser, false))
                      }
                    >
                      {t('friends.decline')}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {outgoing.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('friends.outgoingPending', {
              names: outgoing.map((r) => r.displayName).join(', '),
            })}
          </p>
        ) : null}

        <section aria-label={t('friends.addTitle')}>
          <h3 className="mb-2 text-sm font-semibold">{t('friends.addTitle')}</h3>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="friend-search">{t('friends.exactNameLabel')}</Label>
              <Input
                id="friend-search"
                value={searchName}
                onChange={(e) => setSearchName(e.target.value)}
                maxLength={40}
                autoComplete="off"
                placeholder={t('friends.exactNamePlaceholder')}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy || searchName.trim().length === 0}
              onClick={() =>
                void run(async () => {
                  setCandidates(await findFriendCandidate(searchName.trim()))
                })
              }
            >
              {t('friends.find')}
            </Button>
          </div>
          {candidates !== null && candidates.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t('friends.noMatches')}</p>
          ) : null}
          {candidates && candidates.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {candidates.map((candidate) => (
                <li
                  key={candidate.userId}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-sm"
                >
                  <Avatar
                    user={{
                      id: candidate.userId,
                      name: candidate.displayName,
                      avatar: candidate.avatar,
                    }}
                    size={32}
                  />
                  <span className="font-medium">{candidate.displayName}</span>
                  <Button
                    type="button"
                    size="sm"
                    className="ml-auto min-h-11"
                    disabled={busy || friendIds.has(candidate.userId)}
                    onClick={() =>
                      void run(async () => {
                        const result = await sendFriendRequest(candidate.userId)
                        return result === 'accepted'
                          ? t('friends.nowFriends', { name: candidate.displayName })
                          : t('friends.requestSent', { name: candidate.displayName })
                      })
                    }
                  >
                    {t('friends.addFriend')}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {addableLobbyPlayers.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {addableLobbyPlayers.map((player) => (
                <li
                  key={player.id}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-sm"
                >
                  <Avatar user={player} size={32} />
                  <span className="font-medium">{player.name}</span>
                  <span className="text-muted-foreground">{t('friends.inThisLobby')}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="ml-auto min-h-11"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const result = await sendFriendRequest(player.id)
                        return result === 'accepted'
                          ? t('friends.nowFriends', { name: player.name })
                          : t('friends.requestSent', { name: player.name })
                      })
                    }
                  >
                    {t('friends.addFriend')}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        {blocks.length > 0 ? (
          <section aria-label={t('friends.blockedTitle')}>
            <h3 className="mb-2 text-sm font-semibold">{t('friends.blockedTitle')}</h3>
            <ul className="space-y-2">
              {blocks.map((blocked) => (
                <li
                  key={blocked.userId}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-sm"
                >
                  <span className="font-medium">{blocked.displayName}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="ml-auto min-h-11"
                    disabled={busy}
                    onClick={() => void run(() => unblockUser(blocked.userId))}
                  >
                    {t('friends.unblock')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 self-start"
          disabled={busy}
          onClick={() => void refresh()}
        >
          {t('friends.refresh')}
        </Button>
      </CardContent>
    </Card>
  )
}

function errorText(err: unknown, t: (key: string) => string): string {
  if (err instanceof FriendsError) {
    switch (err.code) {
      case 'FRIENDS_SIGN_IN_REQUIRED':
        return t('friends.signInPrompt')
      case 'FRIENDS_RATE_LIMITED':
        return t('friends.rateLimited')
      case 'FRIENDS_DECLINE_COOLDOWN':
        return t('friends.declineCooldown')
      case 'FRIENDS_USER_NOT_FOUND':
        return t('friends.userNotFound')
      case 'FRIENDS_NOT_FRIENDS':
        return t('friends.notFriends')
      default:
        return t('friends.unavailable')
    }
  }
  return t('friends.unavailable')
}
