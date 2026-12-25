# Deploying from GitHub Actions

Two workflows, both started by hand from the Actions tab, on `master` only. Neither runs for pull requests, so forks never see the secrets.

| Workflow | What it does |
|----------|--------------|
| **Migrate database** | Lists pending files in `supabase/migrations`. With **apply** ticked, it runs them and stores the round signing secret in Supabase Vault. |
| **Deploy** | Runs the unit tests, then `scripts/deploy.mjs` for everything or one part. |

Migrate first, then deploy.

## Repo secrets (Settings → Secrets and variables → Actions)

| Secret | Where it comes from |
|--------|---------------------|
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → "Edit Cloudflare Workers" template, plus **Cloudflare Pages: Edit**, limited to one account |
| `CLOUDFLARE_ACCOUNT_ID` | `npx wrangler whoami` |
| `SUPABASE_DB_URL` | Supabase → Connect → **Session pooler** address with the database password filled in (percent-encode any symbols in it). The direct address needs IPv6, which GitHub's runners lack. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API keys. Both end up in the public bundle. |
| `ROUND_RESULT_SECRET` | 32 or more random characters. Used by both workflows, so the worker and database always match. |
| `VITE_DISCORD_CLIENT_ID`, `VITE_DISCORD_TOKEN_URL`, `VITE_PARTYKIT_HOST` | See `.env.deploy.example` |
| `DISCORD_CLIENT_SECRET`, `DISCORD_PUBLIC_KEY` | Optional. Without them the OAuth worker keeps the values it has. |

## A database that was set up by hand

The workflow keeps a list of applied files. If files were run in the SQL editor instead, mark them as applied first, or it will run them again:

```bash
npx supabase@2.122.1 migration repair --db-url "$SUPABASE_DB_URL" --status applied 001 002 003
```

## Pushes to `master`

Cloudflare Pages also builds each push to `master` itself, with the values in `wrangler.toml`. Keep those in step with the secrets, or start a commit subject with `[CF-Pages-Skip]` to skip that build.
