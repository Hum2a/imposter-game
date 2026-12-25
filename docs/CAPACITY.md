# How many tables can we hold?

**Short answer:** many at once. The free plan pays for about **29 hours of awake tables a day**, added up over all of them. A table is awake while a clock runs and for ten seconds after each move. That is the limit we would meet first.

## Measured

`node scripts/load-test.mjs [tables] [players]` starts its own game server on your computer, sits everybody down in the same instant and plays one round at every table. On 25 December 2026, on one Windows PC running the server and all the players:

| | 120 tables of 6 | 300 tables of 6 | 20 tables of 12 |
|---|---|---|---|
| Connections at once | 720 | 1,800 | 240 |
| Tables that failed | 0 | 0 | 0 |
| Dropped connections | 0 | 0 | 0 |
| Sit down, middle / worst | 5.0 s / 5.6 s | 12.1 s / 13.7 s | 1.7 s / 2.0 s |
| Start pressed → every screen, middle / worst | 0.7 s / 0.8 s | 1.4 s / 4.7 s | 0.1 s / 0.2 s |
| Clock runs late, middle / worst | 61 ms / 192 ms | 149 ms / 338 ms | 27 ms / 77 ms |

With 10 tables of 6, sitting down took 0.4 s and the clock was at most 15 ms late.

**How to read it.** One PC did the work of the server and of every phone, so the waits show a full computer, not a slow game. On Cloudflare every table is its own object, on machines near the players, so tables do not slow each other down. What does carry over: nothing breaks, no connection drops, and clocks stay within a third of a second in a rush. These numbers have not been checked on the live server.

## One table

One round at a single table, same computer:

| People | Out per round | Start pressed → every screen |
|---|---|---|
| 12 | 1.0 MB | 15 ms |
| 16 | 1.9 MB | 17 ms |
| **20, the limit** | **3.3 MB** | **18 ms** |
| 24 | 5.6 MB | 20 ms |
| 40 | 20.6 MB | 27 ms |

The server would manage 40. The traffic, on phones above all, is what sets the limit. `MAX_SEATS` counts players, bots and watchers. A table also holds at most 60 connections (`MAX_SOCKETS`), for second tabs and people waiting.

## Everybody at one door

A link goes round and hundreds of people open it in the same second: `node scripts/load-test.mjs storm 300`.

| At the door | Seated | Slowest to sit down | Everybody else told | Start pressed → every screen |
|---|---|---|---|---|
| 60 | 20 | 0.4 s | within 0.5 s | 61 ms |
| 300 | 20 | 0.7 s | within 6 s | 58 ms |
| 1,000 | 20 | 2.6 s | within 22 s | 68 ms |

People who do not fit see "Every chair is taken". Their page hangs up, and knocks again after 12 to 18 seconds, then ever more slowly, up to once in 60 to 90 seconds. There is no order: the first to a free chair gets it. They can open a table of their own. The table itself does not notice them.

300 people waiting for a whole hour make about 15,000 requests, out of the 100,000 a day that everything on the account shares. A public link seen by thousands can therefore still use up the day.

## Splitting the load

- **Tables** are split already: each is its own object, and Cloudflare sets no limit on how many there are. One table is never split further. With 20 people it handles a handful of messages a second, against a guide figure of 1,000 for one object.
- **The public list** is the one object everybody shares. If it nears a few hundred requests a second, give each language its own (`TableDirectory` by name, in `server/src/tables.ts`). The page asks for all languages unless somebody picks one, so it would then ask each.
- **Shared replays** are one object each.

## What a table uses

A round with 6 players: 18 messages in, 120 out (284 KB), about 20 saves. With 12 players: 33 in, 418 out (1.3 MB), about 35 saves. Messages out are free. They grow with the square of the table, because every change goes to everybody and lists everybody.

| Free plan, per day | Allowed | One table | Enough for |
|---|---|---|---|
| Time open | 13,000 GB-s | 450 GB-s an hour | **about 29 table-hours** |
| Rows written | 100,000 | about 20 a round, more if one save counts as several rows | up to 5,000 rounds |
| Requests | 100,000 | about 7 a round (20 messages count as one) | about 14,000 rounds |

The allowance is shared by everything on the Cloudflare account and starts again at 00:00 UTC. Other apps on it hardly touch the first two rows, but they do use up to 35,000 of the 100,000 requests a day that all workers share ([USAGE.md](./USAGE.md)). When it runs out, tables stop working until then. **A table only counts while it is awake.** By Cloudflare's rules it falls asleep ten seconds after the last move, unless a clock is running: in the lobby, between clue rounds and on the result. Everybody stays connected, and the next press wakes it. So the 29 hours are hours of clocks and pressing, not of open tabs. After half an hour without a move everybody is sent home. The code still works afterwards.

On the paid plan ($5 a month) about 890 table-hours a month are included, and each further one costs about half a cent. Prices: [Cloudflare's page](https://developers.cloudflare.com/durable-objects/platform/pricing/), read on 25 December 2026.

## What to do about it

1. Watch it: the Usage workflow warns at 50, 80 and 95 percent ([USAGE.md](./USAGE.md)).
2. Next improvement: sleep while clocks run too, by keeping every clock as an alarm. Alarms may ring late, so this would cost some exactness.
3. Going over the allowance regularly means either that improvement or the paid plan, which is the owner's decision.

## How a table sleeps

- Any pending `later()` in `server/src/room.ts` keeps the table awake. That is right for a clock. For a long wait use `server/src/wakeups.ts`: names and times in storage, and one alarm for whichever comes first.
- A table nobody has been at for a day deletes everything it stored ([MEMORY.md](./MEMORY.md)).
- A table that wakes has forgotten everything except its snapshot and the note on each socket (`seat()`). **New memory in the room must go into `snapshotBody()`**, or be fine to lose after ten seconds. `tests/sleep.test.ts` checks the rest.
- Seen on a local server on 25 December 2026: three players left alone for 16 seconds in the lobby, and for 15 between clue rounds. Both times the table had fallen asleep, and woke on the next press with every seat, clue and setting in place. Not yet seen on the live server.

## Limits on one visitor

One address may make 120 requests a minute, and one connection 120 messages in 10 seconds ([SECURITY.md](SECURITY.md)). So the load test only runs locally: against the live server it would be refused, and it would spend the day's allowance.
