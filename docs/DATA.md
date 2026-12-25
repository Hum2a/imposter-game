# What we keep about people

Every place that holds something about a player, why, and for how long. The [privacy page](../src/legal/PrivacyPage.tsx) says the same in players' words: **change both together**.

## Online, only with a profile

In the Supabase database. Playing as a guest puts nothing here.

| Table | What | Why | Until |
|---|---|---|---|
| Supabase's own `auth.users` | Email or Discord account, last sign-in | Signing in | Account deleted |
| `web_profiles` | Name, linked Discord id | Showing the name | Account deleted |
| `player_rounds` | Result, vote, table code and the imposter's name for each round | Your record and history | Account deleted |
| `player_stats` | Totals of those | Your record | Account deleted |
| `daily_results` | Score for each day | Streaks | Account deleted |
| `saved_word_lists` | Words you saved | Using them again | Account deleted |
| `shared_word_packs` | Packs you shared | The code works | You remove it, or the account goes |
| `shared_pack_reports` | Who reported which pack | Counting each person once | 1 year |
| `shared_profiles` | Link and picture of a shared record | The link works | You stop sharing |
| `friendships`, `blocks` | Who and since when | Friends | You undo it, or the account goes |
| `friend_requests` | Who asked whom | Answering, and not asking again and again | 90 days |
| `lobby_invites` | Who, whom, table code | Inviting | A day after it runs out |
| `presence` | Last time online, table code | "Online" for friends | 30 days |
| `player_usage_events` | Which feature was used | Knowing what to improve | 90 days |

An **online guest** profile unused for a year is deleted whole: nobody can get back into it.

`funnel_daily`, `table_funnel_daily`, `pair_feedback`, `error_daily`, `speed_daily` and `feature_flags` are counts and settings, with nobody in them.

## Elsewhere

| Where | What | Until |
|---|---|---|
| The player's browser | Name, face, rounds, badges, settings, last tables, sign-in | They delete it |
| The table, on the game server | Names, clues, votes of the round being played | Minutes after everybody left |
| Shared replays | Names, drawn faces, clues, votes, words | 7 days |
| Public table list | Reports, with a scrambled address | A day, a week, or a month. See the privacy page |
| Cloudflare's log | "p1 sat down", reported names | Up to 7 days ([LOGS.md](./LOGS.md)) |
| Backups | A copy of the database, encrypted | 30 days ([BACKUPS.md](./BACKUPS.md)) |

## Taking it or deleting it

Players do it themselves: **profile → Your data**, on the website. The file has the browser's part and everything from the tables above. Deleting removes the account and every row at once, then empties the browser.

In other people's rounds the deleted player's id becomes `deleted` and their name goes. One gap: with two imposters both names stand in one field, and only the first player's id is stored, so the second name stays there.

**Somebody asks by message:** answer within a month. Ask them to use the button. If they cannot get in, find them in Supabase under Authentication, make sure it is them (a message from that email address), and run `select public.forget_player('their id');`.

## Old data

`tidy_up()` runs every night at 03:17 UTC inside the database. If it stops, the Alerts workflow fails and GitHub emails: look in Supabase under Integrations → Cron, then run `select public.tidy_up();`.

## Who may see it

`tests/database-access.test.ts` lists every table and function and who may use it, and tries each one as a visitor, a player, another player and the dashboard. A new table or function fails it until it is listed. A table about people must also be in `export_my_data` and `forget_player`, or the tests fail. We keep no files: a storage bucket would need a migration, which fails there too.
