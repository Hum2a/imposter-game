# How many tables can we hold?

**Short answer:** many at once, but not for long on the free plan. It pays for about **29 hours of open tables a day**, added up over all of them. That is the limit we would meet first.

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

## What a table uses

A round with 6 players: 18 messages in, 120 out (284 KB), about 20 saves. With 12 players: 33 in, 418 out (1.3 MB), about 35 saves. Messages out are free. They grow with the square of the table, because every change goes to everybody and lists everybody.

| Free plan, per day | Allowed | One table | Enough for |
|---|---|---|---|
| Time open | 13,000 GB-s | 450 GB-s an hour | **about 29 table-hours** |
| Rows written | 100,000 | about 20 a round, more if one save counts as several rows | up to 5,000 rounds |
| Requests | 100,000 | about 7 a round (20 messages count as one) | about 14,000 rounds |

The allowance is shared by everything on the Cloudflare account and starts again at 00:00 UTC. Other apps on it hardly touch the first two rows, but they do use up to 35,000 of the 100,000 requests a day that all workers share ([USAGE.md](./USAGE.md)). When it runs out, tables stop working until then. An open table counts even while nobody does anything, so a forgotten tab uses as much as a game.

On the paid plan ($5 a month) about 890 table-hours a month are included, and each further one costs about half a cent. Prices: [Cloudflare's page](https://developers.cloudflare.com/durable-objects/platform/pricing/), read on 25 December 2026.

## What to do about it

1. Watch it: the Usage workflow warns at 50, 80 and 95 percent ([USAGE.md](./USAGE.md)).
2. Next improvement: let quiet tables sleep. The room already saves itself and can come back from a restart, so it could use Cloudflare's hibernation, which stops the clock while nobody plays.
3. Going over 29 table-hours a day regularly means either that improvement or the paid plan, which is the owner's decision.

## Limits on one visitor

One address may make 120 requests a minute, and one connection 120 messages in 10 seconds ([SECURITY.md](SECURITY.md)). So the load test only runs locally: against the live server it would be refused, and it would spend the day's allowance.
