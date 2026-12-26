# Is the game up?

Twice an hour GitHub arrives like a player (`scripts/probe.mjs`): it opens the website, checks that the page is built for the right game server, asks the game server and the sign-in worker, and sits down at a table of its own.

## The goals

| Goal | Counted as |
|---|---|
| Up for **99.5%** of each month, so at most about 3½ hours down | Minutes a `downtime` issue was open |
| A seat within **3 seconds** | Slower than that three times in a row counts as down |

One bad try is not an outage: the probe tries three times, 20 seconds apart. On the first of each month a closed issue says how the last one went and how much of the allowance is left. When it is used up, fix the cause before adding anything new.

## Switch it on

**On since 25 December 2026.** On a copy of the project, leave it off until that is live:

```bash
gh variable set UPTIME --body on --repo Hum2a/imposter-game
```

It needs the repo secrets `VITE_PARTYKIT_HOST` and `VITE_DISCORD_TOKEN_URL`. **Run workflow** under Actions → Uptime tries it once without opening an issue. Before planned work, set it to `off`.

## The game is down

GitHub emails you an issue called "The game is down". It closes itself once the game is back.

| The issue says | Look at |
|---|---|
| … does not answer | The same places as below, and whether the address still exists |
| The website answers … | Cloudflare → imposter-game → Deployments. Roll back to the last good one ([DEPLOY.md](./DEPLOY.md)) |
| The website is built for another game server | The last website build had the wrong `VITE_PARTYKIT_HOST`. Fix it and deploy, or roll back |
| The game server answers …, could not connect, hung up | Cloudflare → imposter-party → Logs ([RUNBOOK_ERRORS.md](./RUNBOOK_ERRORS.md)). An error about duration or requests means the free allowance is used up until 00:00 UTC ([CAPACITY.md](./CAPACITY.md)) |
| The table refused the probe | The code after it is explained in [LOGS.md](./LOGS.md) under `refused` |
| Sitting down took … | https://www.cloudflarestatus.com first, then the logs |
| The sign-in worker answers … | Only Discord players are locked out. Cloudflare → imposter-discord-oauth → Logs |

## What it does not see

- Cloudflare's bot protection stops GitHub's machines at `imposter-game.site`. The probe then checks the same build at its `pages.dev` address. A fault that only stops real people at the main address goes unseen.
- An outage shorter than half an hour can fall between two visits, and GitHub sometimes starts late or skips one. Each outage is counted from the visit that found it to the visit that found it gone.
- It does not play a round, sign in to Discord or read the database. Broken rounds show up as errors ([RUNBOOK_ERRORS.md](./RUNBOOK_ERRORS.md)).
- Its own table uses about 2% of the free allowance.
- GitHub switches off scheduled workflows after 60 days without a commit, and emails you first.
