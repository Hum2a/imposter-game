# Switching things off

Six parts of the game can be turned off without a deploy. Everything is on unless somebody turns it off.

| Name | What goes when it is off |
|---|---|
| `effects` | Sparks, confetti and glows. Cards still turn. |
| `public_tables` | The public list and quick play. Tables that are open carry on, by invitation. |
| `friends` | The friends panel in the lobby |
| `analytics` | Visit, table and round totals, and Plausible. Error reports carry on. |
| `replays` | Sharing a replay, and links already shared. They work again when it is back on. |
| `special_modes` | Special roles, chaos rounds and clue twists, from the next round. The host's settings are kept. |

## Turn one off

In the Supabase SQL editor:

```sql
update feature_flags set is_off = true, why = 'Lists show empty tables' where name = 'public_tables';
```

`false` turns it on again. The game server looks once a minute, and a page asks when it opens, so allow two minutes and a reload. Check it at `/status` on the website.

If the database is down, the last answer stands. To turn something off without the database, set `FLAGS_OFF = "friends,replays"` in `wrangler.party.toml` and deploy the game server.

## Keep the list short

- After two weeks off, the Alerts workflow fails and GitHub emails you. Fix the thing and turn it on, or delete it along with its switch.
- A new switch needs a reason: something risky, that the game can do without. Add it to `server/src/flags.ts`, `src/lib/flags.ts`, a migration, the three languages and the table above. A test checks that they agree.
