# Staging

A second copy of everything, with names of its own, so real players notice nothing. **It does not exist yet**: the first deploy below creates the workers. All of it fits the free plan, but it shares the plan's daily limits with the live game.

## 1. Copy env files

```bash
cp .env.deploy.staging.example .env.deploy.staging
npx wrangler pages project create imposter-game-staging --production-branch master
```

See what would run, then run it:

```bash
DEPLOY_ENV_FILE=.env.deploy.staging node scripts/deploy.mjs all --dry-run
DEPLOY_ENV_FILE=.env.deploy.staging node scripts/deploy.mjs all
```

`npm run infra:check` compares staging with production. The script refuses a staging file that still has a live worker's name. A test keeps the staging template's settings the same as production's.

On Windows PowerShell:

```powershell
$env:DEPLOY_ENV_FILE=".env.deploy.staging"; node scripts/deploy.mjs all
```

`scripts/deploy.mjs` reads `DEPLOY_ENV_FILE` when set; default remains `.env.deploy`.

## 2. Suggested staging variables

| Variable | Notes |
|----------|--------|
| `CF_PAGES_PROJECT_NAME`, `PARTY_WORKER_NAME`, `OAUTH_WORKER_NAME` | Names of their own. Required. |
| `VITE_SUPABASE_URL` and its key | A separate Supabase project with the same migrations, or leave empty: the game works without accounts |
| `VITE_PARTYKIT_HOST` | Staging party worker hostname (no `https://`) |
| `VITE_DISCORD_CLIENT_ID` | Optional second Discord app for Activity testing |
| `VITE_DISCORD_TOKEN_URL` | Staging Worker `/api/token` URL if not same-origin |
| Worker secrets | Match the staging Discord app. `JOIN_JWT_SECRET` is put on the party worker; `PARTYKIT_JWT_SECRET` stays on the OAuth worker |

## 3. Discord Developer Portal

- Either create a **duplicate application** for staging, or map Activity URL prefixes to a **preview** Pages hostname (e.g. `*.pages.dev` deployment).
- Keep production mappings on the production app only.

## 4. Analytics

Set `VITE_PLAUSIBLE_DOMAIN` in **staging** builds to a test domain or leave unset to avoid polluting production stats. See `.env.example` for Plausible keys.

## 5. Git

- Never commit `.env.deploy.staging` (gitignored via `.env.*`).
- `.env.deploy.staging.example` is only a template. No secrets in it.
