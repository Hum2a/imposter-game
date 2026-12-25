# Friends / social — MVP live in the database

> Status (MUD-279): built to the decided spec — request/accept (mutual
> pending = accept), add by exact display name or from the lobby player
> list, friends see name/avatar/online/joinable lobby only, lobby invites
> reusing the invite link/code (30-minute expiry), remove + block/unblock
> enforced server-side, no public friend lists (RLS + security-definer
> RPCs), rate limits (20 requests/24h, 7-day decline cooldown, 10 invites/
> 10min), signed-in non-anonymous accounts only, heartbeat presence
> (online = seen within 5 minutes, no last-seen exposed).
>
> **Database:** applied to the project on 24 December 2026, with `015` and `016` closing the
> direct ways in. On 25 December the whole flow (ask, accept, presence, invite, stranger, guest,
> block) was run there with two made-up accounts and rolled back. Clients can only call the
> functions; the tables are closed. Tests: `tests/database-privacy.test.ts`.
> UI: `src/components/FriendsPanel.tsx` in the lobby.

This document scopes the **Friends** item from `USER_FEEDBACK_BACKLOG.md` so engineering can estimate work without guessing product details.

## Goals (MVP)

- Let a **logged-in web user** see a small list of **people they’ve added as friends** (bidirectional or request/accept — pick one model early).
- **Invite a friend** to the current lobby via a **deep link** or **share code** they already have (no requirement to solve discovery in v1).
- **Block / remove** with clear UX and server-enforced rules where it matters (e.g. who can see “online” or last-seen).

## Non-goals (v1)

- Full social feed, DMs in-app, or global user search (high abuse surface).
- Guaranteeing “who is imposter” secrecy via crypto on the wire (separate backlog row: per-connection state).

## Suggested technical direction

- **Identity:** reuse existing Supabase auth user id as the stable `userId` everywhere.
- **Data:** new tables, e.g. `friend_requests`, `friendships` (or single `friend_edges` with status), optional `blocks`. Row-level security so users only read their own edges.
- **Presence / online:** optional second phase — either Postgres + polling, or a small Worker/PartyKit channel scoped to friend pairs (watch costs and privacy).

## Client touchpoints

- **Account & profile:** “Friends” section — list, pending requests, accept/decline, remove.
- **Lobby:** “Invite friends” could open a picker that copies the same invite link/code as the main share UI.

## Product decisions (decided 13 Dec 2026)

Humza asked for the most recommended option for each open decision. The defaults below are the conventional, privacy-safe choices. The Linear ticket is MUD-279.

- **Friendship model:** request/accept, and friendships are mutual. A request stays pending until the other person accepts it; nothing is auto-accepted. If someone sends a request to a person who already requested them, that counts as accepting.
- **Adding someone:** by exact display name/handle, or "Add friend" from the lobby player list. No global user search, suggestions or contacts import.
- **What friends can see:** display name and avatar (the avatar already shown in public lobbies), online/offline status, the friend's current lobby if it is joinable, and a join-lobby invite. No last-seen time, game history, stats, email or Discord id.
- **Lobby invites:** reuse the existing lobby invite link/code. Invites expire when the lobby closes or after 30 minutes. Only friends can invite each other.
- **Remove and block:** both supported and enforced server-side. Blocking removes the friendship and any pending requests, stops requests and invites both ways, and hides presence both ways. The blocked person is not told.
- **Friend lists are private:** only the owner can see their friends, requests and blocks, enforced with Supabase row-level security.
- **Rate limits:** at most 20 friend requests per user per rolling 24 hours; 7-day cooldown before re-requesting someone who declined; at most 10 lobby invites per user per 10 minutes.
- **Accounts:** friends need a signed-in (non-anonymous) account.
- **Presence:** simple online/offline in the MVP; no realtime presence channel in v1.

When these are decided, split into tickets: schema + RLS, API routes or Edge Functions, UI, and analytics/error handling.
