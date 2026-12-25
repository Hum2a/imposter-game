# Following a table through the log

The game server writes one line for each thing that happens at a table. Read them in Cloudflare → Workers & Pages → imposter-party → Logs, kept for up to 7 days, or live with `npx wrangler tail -c wrangler.party.toml --format json`.

## A table got stuck

1. Ask for the **table reference** at the bottom of the Table menu, like `72e0bacb74`.
2. In Cloudflare, filter on `table = 72e0bacb74`, oldest first.
3. Read down to the last line. The game waited for whatever should have come next.

| `event` | Meaning | Also has |
|---|---|---|
| `join`, `watching`, `back`, `moved` | Sat down, came to watch, came back, came from another device | `who`, `phase` |
| `lost`, `left` | Connection dropped, seat given up | `who`, `phase` |
| `refused` | Not let in | `code`, `phase` |
| `denied` | Asked for something only the host, a player or a watcher may do. One or two are late clicks; five from one table is somebody trying doors | `type`, `phase` |
| `hung_up` | A connection sent nonsense or far too much, and was closed | `why`, `phase` |
| `phase` | The round moved on | `from`, `to`, `round`, `seats`, `seconds` in the old phase |
| `clue`, `vote` | Somebody wrote a clue or voted | `who`, `done` so far, `seats` |
| `pause`, `resume` | The host stopped or restarted the clock | `phase` |
| `restart` | The server restarted and put the table back | `phase` |
| `server_error` | Something broke | See [RUNBOOK_ERRORS.md](./RUNBOOK_ERRORS.md) |

Usual finds: `phase` to `voting` and then fewer `vote` lines than `seats` means somebody left without a `left` line. `restart` with nothing after it means nobody came back. Many `refused` with `SEAT_TAKEN` means a browser lost its seat key.

## What is never in it

No names, words, clues, votes' targets, player ids, room codes, tokens or addresses. The reference is random, not made from the room code, because a short code can be guessed back. People are `p1`, `p2` in the order they arrived. An empty table gets a new reference.

Two other lines do carry the room code, because somebody has to look into them: `table_report` and `player_report`, only for tables on the public list. Cloudflare's own line per request is switched off, as it would keep the address.

## Levels and sampling

`info` for everyday lines, `warn` for `refused`, `denied`, `hung_up` and `restart`, `error` for things that broke. Set `LOG_SAMPLE` to `0.2` to keep one table in five. A table is kept whole or not at all, and warnings and errors always stay. The free plan takes 500 MB a day and a round is a few kilobytes, so there is no need yet.
