# Deploying

Three parts go live separately, in this order:

1. **Sign-in worker** (`wrangler.worker.toml`): Discord sign-in and the `/imposter` command.
2. **Game server** (`wrangler.party.toml`): one Durable Object per table.
3. **Website** (`wrangler.toml`): the game itself, on Cloudflare Pages.

The database comes before all three when there are new files in `supabase/migrations/`.

## What is live

Checked on 26 December 2026.

| Part | Where | State |
|---|---|---|
| Website | https://imposter-game.site | Live |
| Game server | `imposter-party.humzab.workers.dev` | Live. Signs results, so rounds are saved as verified |
| Database | Supabase `imposter-game` | Live, all migrations in. Guests and email sign-in on |
| Uptime probe | GitHub Actions | On |
| Sign-in worker | `imposter-discord-oauth.humzab.workers.dev` | Running, but nobody reaches it yet: see below |
| Discord Activity | | **Waiting** for the two address mappings in the portal ([DISCORD_SETUP.md](./DISCORD_SETUP.md)) |
| Discord login on the website | | **Waiting**: off in Supabase |
| Backups | GitHub Actions | On, every night ([BACKUPS.md](./BACKUPS.md)) |
| Migrations from GitHub | GitHub Actions | Working |
| Deploys from GitHub | GitHub Actions | Working, started by hand ([DEPLOY_WORKFLOWS.md](./DEPLOY_WORKFLOWS.md)) |
| Usage warnings | GitHub Actions | On, every hour ([USAGE.md](./USAGE.md)) |

## The first time

1. `npx wrangler login`
2. `cp .env.deploy.example .env.deploy` and fill it in. Git ignores the file.
3. Create the database by running `supabase/migrations/` in number order, or with the **Migrate database** workflow ([DEPLOY_WORKFLOWS.md](./DEPLOY_WORKFLOWS.md)).
4. In Supabase, under Authentication: turn on **anonymous sign-ins** and **Discord**, and set the site URL to the website's address.
   Then store the signing secret in the Vault, on the game server and on GitHub ([SECRETS.md](./SECRETS.md)). Without it every round is saved without the "verified" mark.
5. `npm run deploy`. Wrangler prints the address of each worker. Put the game server's in `VITE_PARTYKIT_HOST` and the sign-in worker's in `VITE_DISCORD_TOKEN_URL`, in both `.env.deploy` and `wrangler.toml`.
6. `npm run deploy:pages`, so the website knows both addresses.
7. Set up the Discord side: [DISCORD_SETUP.md](./DISCORD_SETUP.md).

## Every time after

```bash
npm run deploy          # everything
npm run deploy:party    # the game server only
```

Or run the **Deploy** workflow on GitHub.

**A push to `master` also puts the website live**, because Cloudflare Pages builds it from Git with the values in `wrangler.toml`. The two workers never deploy that way. Start the commit subject with `[CF-Pages-Skip]` to hold the website back.

Deploying the game server restarts it. Tables are saved and players reconnect by themselves.

## Check it

- `https://<game server>/tables` answers with a list.
- The website opens, and three browsers can finish a round together. With the online profile on, their rounds are saved as verified.
- The Activity starts in a Discord voice channel and signs in.
- The browser console is empty, and the headers are there ([SECURITY_HEADERS.md](./SECURITY_HEADERS.md)).
- The next day, no error alert has arrived ([RUNBOOK_ERRORS.md](./RUNBOOK_ERRORS.md)).

## If something is wrong

| What you see | Look at |
|---|---|
| "Game server not configured" | `VITE_PARTYKIT_HOST` was empty when the website was built. The build log says `VITE_PARTYKIT_HOST → client bundle: yes` or `MISSING`. |
| It never connects | The address in `VITE_PARTYKIT_HOST` must be a host name only: no `https://`, no quotes, and not `YOUR_SUBDOMAIN`. |
| Settings from the Cloudflare dashboard are ignored | Git builds read `[vars]` in `wrangler.toml` instead. |
| The old website is still there after `npm run deploy` | Set `CF_PAGES_BRANCH=master` in `.env.deploy`, or the upload counts as a preview. |
| Discord sign-in says `invalid_grant` | Set `DISCORD_REDIRECT_URI` on the sign-in worker, the same as in the Discord portal. |
| Emails link to localhost | The site URL in Supabase, under Authentication. |

## Going back

**Which part is broken?** Put only that one back. They do not have to match exactly (see below).

| Part | How | Takes |
|---|---|---|
| Website | Cloudflare → Workers & Pages → `imposter-game` → Deployments → ⋯ on the last good one → **Rollback to this deployment** | Moments |
| Game server | `npx wrangler rollback -c wrangler.party.toml` | Moments. Tables come back with the same words. |
| Sign-in worker | `npx wrangler rollback -c wrangler.worker.toml` | Moments |
| Database | Do not go back. Add a new migration that puts it right. If data is gone: [BACKUPS.md](./BACKUPS.md) | Allow an hour |

If your login sees several Cloudflare accounts, set `CLOUDFLARE_ACCOUNT_ID` first.

After going back, `master` still has the bad change, and **the next push puts it live again**. Revert it there straight away.

### When Cloudflare refuses

The game server cannot go back past a deploy that added or removed a Durable Object class (a new `[[migrations]]` tag in `wrangler.party.toml`). Tags `v2` and `v3` are such deploys. Go forward instead:

1. `git revert` the bad change, or check out the last good commit.
2. Keep every class, binding and `[[migrations]]` entry in `wrangler.party.toml`, and the classes' exports in `server/src/index.ts`.
3. `npm run deploy:party`

For the same reason, put a new class live in a deploy of its own.

### Rehearsing it

```bash
node scripts/check-restart-recovery.mjs <older commit>
```

This starts a round, swaps in the older server with the same saved table, and then swaps back. On 25 December 2026, going back one day (`8b2d874`) and a few hours (`85d44e4`) both kept the table, the words and all seats. Everyone was back in under 3 seconds each time. That was on one computer, not on Cloudflare.

## Old and new together

During a deploy, and for as long as somebody keeps a tab open, old pages talk to the new server or the other way round.

- **Old page, new server:** the page ignores fields it does not know, and the server fills in settings that are missing.
- **New page, old server:** the server ignores messages it does not know, so a new button does nothing until the server is updated. Deploy the server first.
- **Saved tables:** missing parts get their defaults. A table that cannot be read opens as a fresh lobby.
- **A page whose files are gone** reloads itself once. The seat is kept.
- **Installed copies** say when a new version is ready ([OFFLINE.md](./OFFLINE.md)).

What counts as too old, and how players are told: [RELEASES.md](./RELEASES.md).

So: add fields rather than rename them, and never give an old message a new meaning.
