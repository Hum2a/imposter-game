# Staying inside the free plans

Nothing here can run up a bill: on a free plan, a service stops instead. The **Usage** workflow warns before that. Each hour it compares today's use with the limits, and opens a GitHub issue at 50, 80 and 95 percent. It closes the issue once use is back under 50 percent.

See the numbers under Actions → Usage → the newest run, or on your computer:

```bash
CLOUDFLARE_ACCOUNT_ID=<id> npm run usage
```

That uses your `npx wrangler login`. It shows today and the seven days before.

## The limits

| What | Free | When it is used up |
|---|---|---|
| Time tables are open | 13,000 GB-s a day, about 29 table-hours ([CAPACITY.md](./CAPACITY.md)) | Tables can stop working until 00:00 UTC |
| Requests to tables, and rows they save | 100,000 of each a day | The same. Without rows, no table can start |
| Requests to all workers | 100,000 a day | Workers refuse requests until 00:00 UTC |
| Space tables take | 5 GB | Tables cannot save |
| Database size | 500 MB, for all projects of the organisation together | Supabase refuses requests. The game goes on without accounts |
| Database traffic | 10 GB a month, half of it cached | The same. **Not watched here:** look in Supabase → organisation → Usage |

Cloudflare's limits are for the **whole account**, and other apps on it already use a good part: up to 35 percent of the worker requests on a day in December 2026, before this game had any players.

The database number is this project only. Supabase also pauses a free project after a week with hardly any use, and emails first.

## What to do

**At 50 percent.** Look at the days before. A busy evening needs nothing: the count starts again at 00:00 UTC.

**At 80 percent**, if the day is far from over:

- *Time tables are open:* switch `public_tables` off ([FLAGS.md](./FLAGS.md)), so strangers stop opening tables and friends can go on by invitation.
- *Requests to all workers:* find the app that is using them in Cloudflare → Workers & Pages → each worker → Metrics. It may not be this one.
- *Rows:* look for one table saving far too often ([LOGS.md](./LOGS.md)).
- *Database size:* see which table grew, then delete what is no longer needed:

  ```sql
  select relname, pg_size_pretty(pg_total_relation_size(relid)) from pg_statio_user_tables order by pg_total_relation_size(relid) desc limit 10;
  ```

**At 95 percent.** Expect tables to stop. Say so where players will see it, with the time it comes back: 00:00 UTC. The only way to lift the limit that day is Cloudflare's paid plan ($5 a month), which only the owner decides.

**Several days a week over 80 percent** means the game has outgrown the free plan: [CAPACITY.md](./CAPACITY.md) has the choices.

## Switch it on

On since 26 December 2026. These are the steps for a new account.

1. In Cloudflare → Manage account → Account API tokens, make a token with only **Account Analytics: Read**, for the one account.
2. `gh secret set CLOUDFLARE_ANALYTICS_TOKEN --repo Hum2a/imposter-game`, and paste it.
3. Actions → Usage → **Run workflow**, and see it go green.
4. `gh variable set USAGE --body on --repo Hum2a/imposter-game`

The repository is public, so the percentages in runs and issues are too.
