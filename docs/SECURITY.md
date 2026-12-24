# Security notes

## WebSocket `JOIN` messages and “fake players”

Party room IDs are effectively public: anyone who knows the room name can open a WebSocket to that party. If the server accepts `JOIN` payloads without verifying identity, a client (or a proxy/repeater) can send crafted `JOIN` messages with arbitrary `userId`, `name`, and `avatar`.

**Mitigations in this project**

- **Optional Discord verification** (`JOIN_VERIFY` / equivalent env): the server checks the Discord OAuth token against the claimed `userId`.
- **Optional party join JWT**: short-lived JWT minted by your backend; the server verifies it before accepting `JOIN`.
- **Input limits**: `userId`, `name`, and `avatar` are trimmed and length-capped on the server so oversized or noisy payloads cannot blow up state.

**Operational guidance**

- Enable **either** verified Discord join **or** party JWT in production builds that are exposed on the public internet.
- Treat “who is in the lobby” as **untrusted** until join verification is on; do not use the same room naming for anything confidential.

## Supabase email links pointing at `localhost`

If confirmation, magic-link, or password-reset emails contain links to `http://localhost`, the **Site URL** and **Redirect URLs** in the Supabase project are still set for local development.

**Fix**

1. In Supabase Dashboard → **Authentication** → **URL configuration**, set **Site URL** to your production origin (e.g. `https://yourgame.example`).
2. Add the same origin (and any preview deploy URLs) to **Redirect URLs**.
3. Use matching `VITE_*` / deployment env vars so the client’s OAuth and email flows target the same host.

## Who is the imposter

The room keeps the full assignment in memory. `serializeForViewer` sends each connection only that player's own `isImposter` flag and only their own word (`word` for crew, `imposterWord` for the imposter). Spectators and sockets that have not joined receive neither word and no imposter flag. Both words and every flag are included once the phase is `reveal`. The host's draft next-round pair stays host-only in the lobby, because they typed it.

This stops a modified client from reading other players' roles off the socket. It does not stop a player from saying their word out loud.

## Invite previews

`GET /parties/main/<room>` says whether anyone is in a room. Unless the host turns it off, it also gives the host's name, the player count and whether a game is on. Anyone with the code could see the same by joining. It never includes words, roles or other names. Room codes are left out of analytics.

## Host tools and moving a seat

- **Host tools** (`TRANSFER_HOST`, `KICK_PLAYER`, `BAN_PLAYER`, `MUTE_PLAYER`) are checked on the server: only the seated host, only on another person. Each one is added to `modLog`, which the whole table can read.
- **A ban** holds for a day and survives a restart. It matches the player id and the browser's seat key, so a new guest name in the same browser is still refused. Someone who clears their browser data or uses another device comes back as a new guest: without accounts, a ban cannot do more than that.
- **Hiding a player** blanks their clues, quick phrases and last words for everyone, including the timeline. Their name, votes and final guess still show.
- **Moving a seat**: `GET_SEAT_CODE` sends a 16-character code only to the seat's own socket. It works once, for five minutes, and a newer code replaces it. It sits after the `#` in the link, so browsers never send it to a server. Whoever opens the link gets the seat, word included, so treat it like a password.
- The old device is taken off the table before the new one is seated. Codes are never saved, logged or put in room state.
- Player ids come from the browser, so `moveSeat` renames only the fields that hold ids.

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
