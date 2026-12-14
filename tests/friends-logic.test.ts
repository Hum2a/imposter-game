import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  canonicalPair,
  declineCooldownActive,
  friendRequestRateLimited,
  friendsRequireSignIn,
  isOnline,
  lobbyInviteExpired,
  lobbyInviteRateLimited,
  resolveSendRequest,
} from '../src/lib/friends-logic.ts'

const NOW = 1_800_000_000_000
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

test('canonical pair ordering is stable', () => {
  assert.deepEqual(canonicalPair('b', 'a'), ['a', 'b'])
  assert.deepEqual(canonicalPair('a', 'b'), ['a', 'b'])
})

test('friend request rate limit: 20 per rolling 24h', () => {
  const sent = Array.from({ length: 20 }, (_, i) => NOW - i * HOUR)
  assert.equal(friendRequestRateLimited(sent, NOW), true)
  assert.equal(friendRequestRateLimited(sent.slice(0, 19), NOW), false)
  // Requests older than 24h fall out of the window.
  const old = Array.from({ length: 20 }, () => NOW - DAY - 1)
  assert.equal(friendRequestRateLimited(old, NOW), false)
  const mixed = [...old.slice(0, 10), ...sent.slice(0, 10)]
  assert.equal(friendRequestRateLimited(mixed, NOW), false)
})

test('lobby invite rate limit: 10 per rolling 10 minutes', () => {
  const sent = Array.from({ length: 10 }, (_, i) => NOW - i * 30_000)
  assert.equal(lobbyInviteRateLimited(sent, NOW), true)
  assert.equal(lobbyInviteRateLimited(sent.slice(0, 9), NOW), false)
  assert.equal(
    lobbyInviteRateLimited(
      Array.from({ length: 10 }, () => NOW - 11 * 60_000),
      NOW
    ),
    false
  )
})

test('decline cooldown lasts 7 days', () => {
  assert.equal(declineCooldownActive(NOW - 6 * DAY, NOW), true)
  assert.equal(declineCooldownActive(NOW - 7 * DAY - 1, NOW), false)
  assert.equal(declineCooldownActive(null, NOW), false)
})

test('mutual pending request resolves as accepted', () => {
  const base = {
    me: 'me',
    target: 'them',
    alreadyFriends: false,
    pendingFromTarget: false,
    blockedEitherWay: false,
    sentAt: [] as number[],
    lastDeclinedAt: null,
    now: NOW,
  }
  assert.deepEqual(resolveSendRequest(base), { kind: 'pending' })
  assert.deepEqual(resolveSendRequest({ ...base, pendingFromTarget: true }), {
    kind: 'accepted',
  })
  assert.deepEqual(resolveSendRequest({ ...base, alreadyFriends: true }), {
    kind: 'accepted',
  })
  assert.deepEqual(resolveSendRequest({ ...base, blockedEitherWay: true }), {
    kind: 'blocked',
  })
  assert.deepEqual(resolveSendRequest({ ...base, target: 'me' }), { kind: 'invalid' })
  assert.deepEqual(
    resolveSendRequest({ ...base, lastDeclinedAt: NOW - DAY }),
    { kind: 'decline_cooldown' }
  )
  assert.deepEqual(
    resolveSendRequest({
      ...base,
      sentAt: Array.from({ length: 20 }, () => NOW - HOUR),
    }),
    { kind: 'rate_limited' }
  )
})

test('presence online window is 5 minutes, invites expire at 30', () => {
  assert.equal(isOnline(NOW - 4 * 60_000, NOW), true)
  assert.equal(isOnline(NOW - 6 * 60_000, NOW), false)
  assert.equal(isOnline(null, NOW), false)
  assert.equal(lobbyInviteExpired(NOW - 29 * 60_000, NOW, true), false)
  assert.equal(lobbyInviteExpired(NOW - 31 * 60_000, NOW, true), true)
  assert.equal(lobbyInviteExpired(NOW - 60_000, NOW, false), true)
})

test('anonymous and guest identities must sign in for friends', () => {
  assert.equal(friendsRequireSignIn('guest'), true)
  assert.equal(friendsRequireSignIn('cloud_anonymous'), true)
  assert.equal(friendsRequireSignIn('cloud_email'), false)
  assert.equal(friendsRequireSignIn('cloud_discord'), false)
})

test('migration enforces RLS, blocks, rate limits and safe columns', () => {
  const sql = readFileSync(
    new URL('../supabase/migrations/010_friends.sql', import.meta.url),
    'utf8'
  )
  for (const table of ['friend_requests', 'friendships', 'blocks', 'lobby_invites', 'presence']) {
    assert.ok(
      sql.includes(`alter table public.${table} enable row level security`),
      `${table} must enable RLS`
    )
  }
  // No direct client write policies: writes go through the RPCs only.
  assert.ok(!/create policy[^;]*for (insert|update|delete)/i.test(sql))
  // Anonymous sessions are rejected server-side.
  assert.ok(sql.includes("auth.jwt() ->> 'is_anonymous'"))
  // Rate limits and cooldown from the decided spec.
  assert.ok(sql.includes('recent_count >= 20'))
  assert.ok(sql.includes('recent_count >= 10'))
  assert.ok(sql.includes("interval '7 days'"))
  assert.ok(sql.includes("interval '30 minutes'"))
  assert.ok(sql.includes("interval '5 minutes'"))
  // Blocks are only readable by the blocker.
  assert.ok(sql.includes('"blocks_select_blocker"'))
  // list_friends must not return last-seen / email / discord columns.
  const listFriends = sql.slice(sql.indexOf('function public.list_friends'))
  const returns = listFriends.slice(0, listFriends.indexOf('language plpgsql'))
  assert.ok(!/last_seen|email|discord/i.test(returns))
})
