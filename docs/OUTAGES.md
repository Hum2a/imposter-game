# When something is down

| Down | Players notice | You do |
|---|---|---|
| **Game server** | At a table: "Lost the table for a moment". New visitors: "The table isn't answering". Daily puzzle and practice still work. | [UPTIME.md](./UPTIME.md) says where to look. If the last deploy did it, roll back ([DEPLOY.md](./DEPLOY.md)). |
| **Database** | Games work. Saved profiles play as guests for that visit, after at most 8 seconds. Friends, word lists and records do not load, and rounds played meanwhile are not recorded. | https://status.supabase.com, then the project's page. A free project pauses after a quiet week: press Restore. |
| **Sign-in worker** | Only Discord players are locked out. | Cloudflare → `imposter-discord-oauth` → Logs, or roll it back |
| **A bad website** | Anything | Cloudflare → Pages → roll back, then revert on `master` |
| **Free allowance used up** | Nobody can sit down until 00:00 UTC | [CAPACITY.md](./CAPACITY.md) |
| **Cloudflare itself** | Nothing loads, except for people with the offline copy | https://www.cloudflarestatus.com, and wait |

Players can look at https://imposter-game.site/status. One part misbehaving, such as public tables? Switch only that off: [FLAGS.md](./FLAGS.md).

## In order

1. Look at `/status` and start a table yourself. Is it everybody, or one person?
2. Did something go live today? Roll that part back first, and look for the cause afterwards.
3. If it lasts more than 15 minutes, tell players (below).
4. When it is back, play one round. Then write down what happened in the `downtime` issue: when, why, what will stop it next time.

## What to tell players

Say what works, never guess when it will be back, and do not name whose fault it is.

> **Down:** Imposter's tables aren't opening right now. We know, and we're on it. The daily puzzle and the practice round still work. We'll post here when tables are back.

> **Still down:** Still working on it. Next update by [time]. Rounds that were being played may not come back.

> **Back:** Tables are open again. It was down from [time] to [time]. If yours is stuck, open a new one and tell us the reference in the Table menu.

> **Lost data:** Some saved records from [day] are gone. Your account, and playing, are not affected. We're sorry. [What was lost, in one sentence.]

If personal data may have been seen by somebody else: close the leak, note the time, and read https://ico.org.uk/for-organisations/report-a-breach/ the same day. In the UK a leak that could harm people must be reported within 72 hours of finding out.

## Rehearsed on 25 December 2026

On one computer, with real browsers and a round in progress.

| What was broken | What happened | Time |
|---|---|---|
| Game server stopped mid-round, 23 seconds | Player back in the same round, visitor seated | 4.5 s after it returned |
| Database answers with errors | At the table as usual | 1 s |
| Database never answers | **Stuck on "Connecting…" for ever.** Fixed: plays as a guest | now 9 s |
| Older game server put back, then the new one | Table, words and seats kept ([DEPLOY.md](./DEPLOY.md)) | under 3 s each |

Also found and fixed: the notice about a lost connection was at the top of the page, out of sight for anybody writing a clue.

**Not rehearsed:** a rollback and an outage on Cloudflare itself. That needs the staging copy ([STAGING.md](./STAGING.md)).
