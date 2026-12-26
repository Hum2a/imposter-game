# Secrets

Every key and password, who holds it, and how to change it. What each one is for is in [INFRA.md](./INFRA.md). **Never write a value here**, in a commit, a chat, a ticket or a log.

Humza owns all of them.

| Name | Where it is made | Where it is kept | Made | Change by |
|---|---|---|---|---|
| `ROUND_RESULT_SECRET` | Random, 32 characters or more | GitHub, game server, Supabase Vault | 2026-12-26 | 2027-12-26 |
| `JOIN_JWT_SECRET`, `PARTYKIT_JWT_SECRET` | Random, the same in both | Game server, sign-in worker | Not used yet | A year after it is made |
| `JOIN_JWT_SECRET_OLD` | The key before that | Game server, for three minutes | Only during a change | Delete it after |
| `DISCORD_CLIENT_SECRET` | Discord developer portal, OAuth2 | Sign-in worker, `.env.deploy` | Not known | 2027-06-30 |
| `DISCORD_BOT_TOKEN` | Discord developer portal, Bot | Humza's computer | Not known | 2027-06-30 |
| `CLOUDFLARE_API_TOKEN` | Cloudflare, account API tokens, `imposter-game-github-deploy` | GitHub | 2026-12-26 | 2027-12-26 |
| `CLOUDFLARE_ANALYTICS_TOKEN` | Cloudflare, account API tokens, `imposter-game-github-usage`, read only | GitHub | 2026-12-26 | 2027-12-26 |
| `SUPABASE_DB_URL` | Supabase, Database, password | GitHub | 2026-12-26 | 2027-12-26 |
| `BACKUP_PASSPHRASE` | Random, 32 characters or more | GitHub, password manager | 2026-12-26 | Only after a leak. Old backups need the old one. |

Both Cloudflare keys stop working by themselves on 31 January 2028. The deploy key can change every worker and Pages site on the account, because Cloudflare cannot limit it to one.

Write the dates in when you make or change one. Every Monday the Domain workflow fails, and GitHub emails, when a date here has passed.

## What keeps them out

| Where | What |
|---|---|
| Before a commit | `.githooks/pre-commit` looks at what is about to go in. `npm install` switches it on. |
| At GitHub | Push protection refuses known kinds of key. |
| Every pull request | `npm run secrets:scan` on every file, every line ever committed, and the built site. |
| Before the site goes live | The deploy stops if the built site holds a known kind of key or the value of any secret above that it was given. |

`VITE_…` settings are public: they are in the page for everybody to read. That is fine for the Supabase **publishable** key and never for a secret one.

## Changing one

Make the new one, put it everywhere it is kept, check, then remove the old one.

| Name | Steps | Players notice |
|---|---|---|
| `JOIN_JWT_SECRET` | [SECURITY.md](./SECURITY.md), "Join passes" | Nothing |
| `ROUND_RESULT_SECRET` | 1. `gh secret set ROUND_RESULT_SECRET`. 2. `npx wrangler secret put ROUND_RESULT_SECRET -c wrangler.party.toml`. 3. In Supabase's SQL editor: `select vault.update_secret((select id from vault.secrets where name = 'round_result_secret'), 'the new one');` | Rounds that end between 2 and 3 are saved without the "verified" mark. Do them within a minute, when nobody plays. |
| `DISCORD_CLIENT_SECRET` | 1. Reset it in the portal. 2. `npx wrangler secret put DISCORD_CLIENT_SECRET -c wrangler.worker.toml`. 3. Put it in `.env.deploy`. | Nobody can sign in through Discord between 1 and 2. |
| `DISCORD_BOT_TOKEN` | Reset it in the portal. Nothing keeps it running. | Nothing |
| Cloudflare tokens | Roll it at Cloudflare, then `gh secret set`. | Nothing |
| `SUPABASE_DB_URL` | Reset the database password at Supabase, then `gh secret set` with the new address. | Nothing. The game does not use it. |

`wrangler secret put` and `gh secret set` ask for the value, so it never lands in your command history.

## One got out

1. **Change it now**, with the steps above. Deleting the commit is not enough: copies exist within seconds.
2. Look at what it could do, and whether somebody used it: Cloudflare's audit log, Supabase's logs, Discord's portal.
3. Take it out of the file. Write down what happened ([INCIDENTS.md](./INCIDENTS.md)).

## Tried

- **Join key:** changed old to new with passes of both kinds arriving. All got in, and the old key stopped working once removed (`join-jwt.test`, runs every time).
- **Result key:** changed in the order above on a copy of the database: unverified in between, verified after, and a result signed with the old key refused (`verified-rounds.test`, runs every time).
- **Result key, live:** put in all three places on 26 December 2026. A round with three guests was saved as verified for each of them. Changing it while live is not tried.
- **Not tried:** the Discord, Cloudflare and Supabase ones. Those need Humza's own sign-in.
