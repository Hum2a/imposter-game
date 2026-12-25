# Something is breaking

The **Alerts** workflow checks every four hours and fails, so GitHub emails you, when today has three times the usual errors: at least 5 on the game server, or 20 in browsers. It keeps failing until the day ends (UTC) or the numbers are normal again.

## First five minutes

1. Open https://imposter-game.site and start a table in two browsers. Does it work?
2. In the Supabase SQL editor:

   ```sql
   select * from v_errors where last_day >= current_date - 1 limit 20;
   ```

3. Look at `release`. If the top rows all have the newest commit, that release broke it. Roll back first and look for the cause afterwards:
   - **Website:** Cloudflare → Workers & Pages → imposter-game → Deployments → an older one → Rollback.
   - **Game server:** `npx wrangler rollback -c wrangler.party.toml`. Do not go back past a Durable Object migration.
4. If every release has it, something outside changed: check https://www.cloudflarestatus.com, https://status.supabase.com and https://discordstatus.com.

## "We set the table wrong"

Players see this when our own settings disagree. The code in it says which:

| Code | Cause |
|---|---|
| `NO_PARTY_HOST` | The site was built without `VITE_PARTYKIT_HOST`: only the host name of the game server, no `https://`. Set it in `wrangler.toml` and build again. |
| `DISCORD_START` | Discord sign-in did not start: `VITE_DISCORD_CLIENT_ID`, or the `/api/token` mapping in the Discord portal ([DISCORD_SETUP.md](./DISCORD_SETUP.md)). |
| `JOIN_NEED_TOKEN` | `JOIN_VERIFY` is on, and the player's app sent no Discord token. |
| `JOIN_PARTY_JWT_REQUIRED` | `JOIN_JWT_REQUIRED` is on, but the site was built without `VITE_USE_PARTY_JWT`. |
| `JOIN_PARTY_JWT_INVALID` | `PARTYKIT_JWT_SECRET` on the sign-in worker differs from `JOIN_JWT_SECRET` on the game server. |
| `JOIN_PARTY_JWT_MISCONFIG` | `JOIN_JWT_REQUIRED` is on, and `JOIN_JWT_SECRET` is missing. |

## Reading a row

| Column | Meaning |
|--------|---------|
| `side` | `client` = somebody's browser, `server` = the game server |
| `area` | `screen` (the page crashed), `script`, `promise`, `discord` (sign-in), `message` (a player's action), `timer`, `request`, `room` |
| `release` | The commit. `git show <release>` |
| `text` | The message. `<text>`, `<id>`, `<url>` and `<email>` stand for things taken out |
| `spot` | File, line and column. For the website that is the built file: check out the release, run `npx vite build --sourcemap`, and look it up |

Server errors are also in Cloudflare → imposter-party → Logs, as `server_error`. `table` there leads to everything that table did just before: [LOGS.md](./LOGS.md). For a live look: `npx wrangler tail -c wrangler.party.toml`.

## Good to know

- One broken message or timer no longer stops a room. The table carries on and the error is reported.
- A browser reports each problem once per tab, five at most.
- Browsers that ask not to be tracked send nothing, so the real number is higher.
- Anybody can call the counter. A spike with odd messages and a game that works is probably a prank.
- Nothing is reported from a local game.
