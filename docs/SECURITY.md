# Security notes

## WebSocket `JOIN` messages and “fake players”

Party room IDs are effectively public: anyone who knows the room name can open a WebSocket to that party. If the server accepts `JOIN` payloads without verifying identity, a client (or a proxy/repeater) can send crafted `JOIN` messages with arbitrary `userId`, `name`, and `avatar`.

**Mitigations in this project**

- **`JOIN_VERIFY`**: the server asks Discord whose sign-in it is, and whether it was made for our app.
- **`JOIN_JWT_REQUIRED`** (join passes): the sign-in worker asks Discord once and writes a pass for that person and that table. See below.
- Both count only for tables inside Discord. Web tables are for guests, who have no sign-in to show; there the seat key tells people apart.
- **Input limits**: `userId`, `name`, and `avatar` are trimmed and length-capped on the server so oversized or noisy payloads cannot blow up state.

**Operational guidance**

- Turn one of them on once a real Discord round has been played with it. `JOIN_VERIFY` needs no key.
- Treat “who is in the lobby” as **untrusted** until join verification is on; do not use the same room naming for anything confidential.

## Join passes

A pass names one Discord user and one table, lasts two minutes (half a minute more for clocks that disagree) and works once. The page asks for a new one each time it connects.

**Changing the key** without turning anybody away:

1. Game server: `JOIN_JWT_SECRET` = the new key, `JOIN_JWT_SECRET_OLD` = the old one. Deploy `party`.
2. Sign-in worker: `PARTYKIT_JWT_SECRET` = the new key. Deploy `worker`.
3. Three minutes later: `npx wrangler secret delete JOIN_JWT_SECRET_OLD -c wrangler.party.toml`.

If a key leaked, skip step 1's old key: people joining in that minute have to reload.

## Signing in

| | How |
|---|---|
| Discord Activity | Discord hands the page a one-time code, and the sign-in worker swaps it. The app's secret never leaves the worker. The sign-in lives in memory only |
| Web profile | Supabase with PKCE: the address carries a code that only the browser that asked can use |
| Kept in the browser | The web profile's sign-in, because there is no server of ours to keep it. Only our own scripts may run on the page |
| Running out | After an hour, renewed by itself. One that was ended elsewhere is dropped |
| Signing out | "Play as guest" ends it here. "Sign out everywhere" ends it on every device; the others can carry on for up to an hour. A new password ends all the others |

A password reset or confirmation link has to be opened in the browser that asked for it. Elsewhere the address is still confirmed, but the person signs in by hand.

**Attack checklist**, 25 December 2026. Repeat it when signing in changes.

- [x] Another website asks our worker to sign somebody in: refused, Discord is not asked (`signin.test`)
- [x] A code used twice, made up, or very long: a plain "failed", without Discord's own words
- [x] A Discord sign-in made for another app: refused by both workers
- [x] A code copied out of the address into another browser: useless
- [x] A pass changed, unsigned, too old, for somebody else, for another table, or used twice: refused (`join-jwt.test`)
- [x] An ended sign-in: dropped at the next renewal
- [x] The same against the live site, 26 December 2026, with guests: a session renews, "sign out everywhere" ends it, an account deletes itself, and one guest cannot read, change or delete another's rows or invent a verified round
- [ ] Discord login on the live site, once it is switched on

## Other websites

There are no cookies, so no other site can act with somebody's sign-in. On top of that:

- **Game server:** `ALLOWED_WEB_ORIGINS` lists the sites whose pages may open a table; the game inside Discord is always allowed. A browser always says which page opens a connection, so one without it is refused. Reading a public address without it is fine: that is how a page reads from its own address.
- **Sign-in worker:** only the game's own address inside Discord. `/api/interactions` is for Discord's servers and needs their signature.
- A program that is not a browser can claim to be any site. This stops other people's pages, not scripts; those meet the limits below.

## Supabase email links pointing at `localhost`

If confirmation, magic-link, or password-reset emails contain links to `http://localhost`, the **Site URL** and **Redirect URLs** in the Supabase project are still set for local development.

**Fix**

1. In Supabase Dashboard → **Authentication** → **URL configuration**, set **Site URL** to your production origin. Ours has been `https://imposter-game.site` since 26 December 2026.
2. Only other origins, such as previews, need a line under **Redirect URLs**. The site's own addresses are allowed already.
3. Use matching `VITE_*` / deployment env vars so the client’s OAuth and email flows target the same host.

## Who is the imposter

The room keeps the full assignment in memory. `serializeForViewer` sends each connection only that player's own `isImposter` flag and only their own word (`word` for crew, `imposterWord` for the imposter). Spectators and sockets that have not joined receive neither word and no imposter flag. Both words and every flag are included once the phase is `reveal`. The host's draft next-round pair stays host-only in the lobby, because they typed it.

This stops a modified client from reading other players' roles off the socket. It does not stop a player from saying their word out loud.

`tests/role-leaks.test.ts` plays the same round twice with only the secret changed, and requires everybody else to receive exactly the same bytes: other players, late arrivals, people coming back, second tabs, sockets that never joined, the invite preview, and after a server restart. It also lists every field a player may be sent before the result, so a new one fails until somebody has decided whether it gives anything away.

## Invite previews

`GET /parties/main/<room>` says whether anyone is in a room. Unless the host turns it off, it also gives the host's name, the player count and whether a game is on. Anyone with the code could see the same by joining. It never includes words, roles or other names. Room codes are left out of analytics.

## Host tools and moving a seat

- **Host tools** (`TRANSFER_HOST`, `KICK_PLAYER`, `BAN_PLAYER`, `MUTE_PLAYER`) are checked on the server: only the seated host, only on another person. Each one is added to `modLog`, which the whole table can read.
- **A ban** holds for a day and survives a restart. It matches the player id and the browser's seat key, so a new guest name in the same browser is still refused. Someone who clears their browser data or uses another device comes back as a new guest: without accounts, a ban cannot do more than that.
- **Hiding a player** blanks their clues, quick phrases and last words for everyone, including the timeline. Their name, votes and final guess still show.
- **Moving a seat**: `GET_SEAT_CODE` sends a 16-character code only to the seat's own socket. It works once, for five minutes, and a newer code replaces it. It sits after the `#` in the link, so browsers never send it to a server. Whoever opens the link gets the seat, word included, so treat it like a password.
- The old device is taken off the table before the new one is seated. Codes are never saved, logged or put in room state.
- Player ids come from the browser, so `moveSeat` renames only the fields that hold ids.

## Messages

`server/src/messages.ts` lists every message a browser may send, what it must look like, and who may send it: anybody at the table, a player, somebody watching, or the host. A message that is not in the list, or has a field of the wrong kind, never reaches the game. After 20 of those the connection is closed, and also after 600 messages in 10 seconds. Asking for something that is not yours does nothing and is logged as `denied`.

A new message goes in that list and in `tests/authorization.test.ts`, which tries every message as every kind of person. `tests/fuzz.test.ts` sends 30,000 broken and hostile ones.

## What players type

- React writes it as text, and nothing in the code turns text into markup. `tests/plain-text.test.ts` fails if that changes. The page's own rules would stop a script anyway ([SECURITY_HEADERS.md](./SECURITY_HEADERS.md)).
- The server takes out characters nobody can see, ones that turn the reading direction around, and piles of accents (`plain-text.ts`). A name with nothing left becomes "Guest".
- **Pictures** are a drawn suspect, a preset, or the fingerprint of a Discord picture. Never an address: a made-up one could show everybody at the table any file on Discord's server.
- `e2e/hostile-text.spec.ts` seats eight players whose names and pictures are attacks and plays a round with them.

## Strangers and abuse

| Guard | What it does | Where |
|---|---|---|
| Front door | One network address may make 120 requests or connections a minute, then gets a 429. This covers opening tables, trying codes, invite previews and the table list. Counted per Cloudflare location. | `server/src/door.ts`, `Door` in `wrangler.party.toml` |
| Flood | A socket sending more than 120 messages in 10 seconds is ignored until the window ends. Messages over 16,000 characters are dropped. | `room.ts` |
| Rude names | On public tables, family packs, or with `WORD_PROFANITY_FILTER=true`, a rude name becomes "Guest". Names are checked again when a table goes public. | `word-profanity.ts` |
| Rude words | Clues, last words and host pairs are refused on the same tables. | `word-profanity.ts` |
| Host tools | Hide, remove, ban for a day. | above |
| Report a table | Three people take it off the list for a day. | `table-list.ts` |
| Report a player | Three people at two or more public tables within a week block them from public tables: a day the first time, a week after that. They leave the table at once. Private tables still work. | `table-list.ts` |

**Discord.** All of Discord's players arrive through a few shared proxy addresses, so the front door does not count connections from the Activity. A web room (`lobby-…`) is always counted, whatever the request claims to be. Public tables are web only.

**What is kept.** The list stores salted hashes of addresses and seat keys, never the originals. A room holds the address of each open socket in memory and never sends or saves it. A player report writes a `player_report` line to the worker log with the table, the reason, the player's name and the clues they gave this round, so somebody can judge it. Read them under Workers & Pages → imposter-party → Logs.

**Limits.** People behind one address (a school, a flat) share a block. It covers public tables only, runs out by itself, and needs reports from two tables, because of this. Someone who changes both network and browser gets round it.

## JOIN rate limiting

`ImposterRoom` applies a **sliding-window limit** on `JOIN` messages per WebSocket connection and per claimed `userId`. This slows scripted floods and naive “repeater” spam; it is **not** a substitute for join verification.

| Variable | Default | Meaning |
|----------|---------|---------|
| `JOIN_RATE_LIMIT` | on | Set to `false` / `0` to disable (testing only). |
| `JOIN_RATE_WINDOW_MS` | `15000` | Window length (1000–120000). |
| `JOIN_MAX_PER_CONN` | `20` | Max JOINs per connection per window. |
| `JOIN_MAX_PER_USER` | `12` | Max JOINs per `userId` per window. |

Clients receive `ERROR` with code `JOIN_RATE_LIMITED` when over limit.

## Clue text (`CLUE_STRICT_WORD`)

By default, submitted clues must be a **single run of Unicode letters** (`\p{L}`): no spaces, digits, hyphens, underscores, or emoji. The server sends `clueStrictWord: true` in state so the client can filter input the same way.

| Variable | Default | Meaning |
|----------|---------|---------|
| `CLUE_STRICT_WORD` | on | Set to `false` / `0` to allow any single non-whitespace token (1–40 chars), e.g. `ice-cream` or `007`. |

## Threat model (short)

- Modified clients can always lie about UI; server rules and verified joins are the source of truth for identity.
- Transport is WSS in production (TLS); that protects **wire** secrecy, not **logical** secrecy of game payloads broadcast to all players.
