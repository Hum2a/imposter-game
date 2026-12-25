# Deploying

Three parts go live separately, in this order:

1. **Sign-in worker** (`wrangler.worker.toml`): Discord sign-in and the `/imposter` command.
2. **Game server** (`wrangler.party.toml`): one Durable Object per table.
3. **Website** (`wrangler.toml`): the game itself, on Cloudflare Pages.

The database comes before all three when there are new files in `supabase/migrations/`.

## The first time

1. `npx wrangler login`
2. `cp .env.deploy.example .env.deploy` and fill it in. Git ignores the file.
3. Create the database by running `supabase/migrations/` in number order, or with the **Migrate database** workflow ([DEPLOY_WORKFLOWS.md](./DEPLOY_WORKFLOWS.md)).
4. In Supabase, under Authentication: turn on **anonymous sign-ins** and **Discord**, and set the site URL to the website's address.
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
- The website opens, and two browsers can finish a round together.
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
