# What runs where

Every service, setting and secret the game uses. **Names only, never values.** A unit test fails when the code reads a setting that is missing here.

Humza owns all the accounts. Everything is on free plans.

## Services

| What | Name | Set up in | Goes live by |
|---|---|---|---|
| Website | Cloudflare Pages `imposter-game`, address `imposter-game.site` | `wrangler.toml` | Push to `master`, or `npm run deploy:pages` |
| Game server | Cloudflare Worker `imposter-party`, address `imposter-party.humzab.workers.dev` | `wrangler.party.toml` | `npm run deploy:party` |
| Sign-in | Cloudflare Worker `imposter-discord-oauth`, address `imposter-discord-oauth.humzab.workers.dev` | `wrangler.worker.toml` | `npm run deploy:worker` |
| Accounts, history, friends, totals | Supabase project `imposter-game` (London) | `supabase/migrations/` | **Migrate database** workflow |
| Sign-in and Activity | One Discord application | Developer portal, [DISCORD_SETUP.md](./DISCORD_SETUP.md) | By hand |
| Tests, deploys, alerts | GitHub Actions | `.github/workflows/` | [DEPLOY_WORKFLOWS.md](./DEPLOY_WORKFLOWS.md) |
| Page views (off) | Plausible | `VITE_PLAUSIBLE_DOMAIN` | |

`imposter-game.pages.dev` belongs to somebody else. Ours is `imposter-game-f3k.pages.dev`.

## Set by hand in Supabase

Under Authentication. Nothing in the repository sets these, so a new project needs them again.

| Setting | Value |
|---|---|
| Site URL | `https://imposter-game.site`. Addresses on the same site need no entry of their own |
| Anonymous sign-ins | On, for guests who keep a record |
| Email, confirm email | On |
| Discord | Off until its secret is entered |
| Captcha | Off. The game has no captcha box, so switching it on would lock guests out |

## What the game server is connected to

| Binding | What it is |
|---|---|
| `Main` | One Durable Object per table: `ImposterRoom` |
| `Tables` | The public table list, blocks and reports: `TableDirectory` |
| `Replays` | One Durable Object per shared replay: `SharedReplay` |
| `Door` | Rate limit per network address |

## Settings

**Secret** means it must never reach a browser, a commit or a log.

### Website (fixed when it is built)

| Name | For |
|---|---|
| `VITE_PARTYKIT_HOST` | Address of the game server |
| `VITE_DISCORD_CLIENT_ID`, `VITE_DISCORD_TOKEN_URL` | Discord sign-in |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Accounts. The key also goes by `VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY` or `VITE_SUPABASE_ANON_KEY` |
| `VITE_PLAUSIBLE_DOMAIN`, `VITE_PLAUSIBLE_SCRIPT_URL` | Page views, off when empty |
| `VITE_USE_PARTY_JWT` | Goes with `JOIN_JWT_REQUIRED` |
| `VITE_DISCORD_MOCK` | Tests only |

### Game server

| Name | For |
|---|---|
| `ROUND_RESULT_SECRET` | **Secret.** Signs results. The same value is in Supabase Vault as `round_result_secret` |
| `JOIN_JWT_SECRET` | **Secret.** Checks join passes. Same value as `PARTYKIT_JWT_SECRET` |
| `JOIN_JWT_SECRET_OLD` | **Secret.** The key before that, only while changing it ([SECURITY.md](./SECURITY.md)) |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Where totals and errors are counted. Filled in by the deploy |
| `RELEASE` | The commit. Filled in by the deploy |
| `ALLOWED_WEB_ORIGINS`, `ALLOW_DISCORD_ACTIVITY_ORIGINS` | Which sites' pages may open a table |
| `JOIN_VERIFY`, `JOIN_JWT_REQUIRED` | Stricter joining inside Discord, off by default. They need `DISCORD_CLIENT_ID`, which the deploy fills in |
| `PUBLIC_TABLES` | `false` closes the public table list |
| `LOG_SAMPLE` | 0 to 1: how many tables keep their everyday log lines ([LOGS.md](./LOGS.md)). Everything without it |
| `FLAGS_OFF` | Parts to switch off when the database cannot say so ([FLAGS.md](./FLAGS.md)) |
| `WORD_PROFANITY_FILTER`, `CLUE_STRICT_WORD` | Word checks |
| `JOIN_RATE_LIMIT`, `JOIN_RATE_WINDOW_MS`, `JOIN_MAX_PER_CONN`, `JOIN_MAX_PER_USER` | Join limits |

### Sign-in worker

| Name | For |
|---|---|
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | The second is **secret** |
| `DISCORD_PUBLIC_KEY` | Checks that `/imposter` calls come from Discord |
| `DISCORD_REDIRECT_URI` | Only if Discord asks for it |
| `PARTYKIT_JWT_SECRET` | **Secret.** Signs join passes |

### GitHub and your own computer only

| Name | For |
|---|---|
| `CLOUDFLARE_API_TOKEN`, `SUPABASE_DB_URL` | **Secret.** Workflows only |
| `BACKUP_PASSPHRASE` | **Secret.** Opens the backups ([BACKUPS.md](./BACKUPS.md)). Also in Humza's password manager |
| `CLOUDFLARE_ANALYTICS_TOKEN` | **Secret.** Reads usage numbers, nothing else ([USAGE.md](./USAGE.md)) |
| `BACKUPS`, `UPTIME`, `USAGE` | Repository variables. `on` starts the nightly backup, the probe ([UPTIME.md](./UPTIME.md)) and the usage check |
| `CLOUDFLARE_ACCOUNT_ID` | Which Cloudflare account |
| `CF_PAGES_PROJECT_NAME`, `CF_PAGES_BRANCH`, `PARTY_WORKER_NAME`, `OAUTH_WORKER_NAME` | Where a deploy goes |
| `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID` | The first is **secret**. Only for `scripts/register-discord-commands.mjs` |

## Is it still true?

```bash
npm run infra:check
```

Compares `.env.deploy` with `.env.deploy.staging`, and both with the secrets really on the workers. It lists what is missing, what differs, and what should differ but does not. It prints names, never secret values, and changes nothing.
