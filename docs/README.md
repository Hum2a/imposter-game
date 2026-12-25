# Documentation index

Start here when you need depth beyond the root [README](../README.md).

| Doc | Purpose |
|-----|---------|
| [LAUNCH_PLAN.md](./LAUNCH_PLAN.md) | **Primary runbook** — phases from repo sanity → production Discord Activity, env order, verification. |
| [ART_DIRECTION.md](./ART_DIRECTION.md) | The look: colours, fonts, spacing and motion, and what each is for. |
| [SOUND.md](./SOUND.md) | Music, sound effects and vibration: what plays when, and how to change it. |
| [EFFECTS.md](./EFFECTS.md) | Which visual effects are used, which were removed, and why. |
| [SECURITY_HEADERS.md](./SECURITY_HEADERS.md) | What browsers are told to allow, and how to add something. |
| [LOOKS.md](./LOOKS.md) | Picture tests: what they cover, and accepting a new look. |
| [DEPENDENCIES.md](./DEPENDENCIES.md) | How and when package updates go in. |
| [SPEED.md](./SPEED.md) | Size and speed limits every pull request must meet. |
| [OFFLINE.md](./OFFLINE.md) | Installing the game, opening it offline, and how updates arrive. |
| [CAPACITY.md](./CAPACITY.md) | How many tables the free plan holds, and the load test. |
| [FUNNEL.md](./FUNNEL.md) | The Monday look: how far tables and visits get, and drop alerts. |
| [RUNBOOK_ERRORS.md](./RUNBOOK_ERRORS.md) | What to do when an error alert arrives. |
| [ROADMAP.md](./ROADMAP.md) | Audit of what works, what was unfinished, and the checklist for this pass. |
| [POST_LAUNCH.md](./POST_LAUNCH.md) | Short post-deploy checklist and follow-ups. |
| [DEPLOY_WORKFLOWS.md](./DEPLOY_WORKFLOWS.md) | Deploys and database migrations from GitHub Actions, and the secrets they need. |
| [STAGING.md](./STAGING.md) | Staging deploys with `.env.deploy.staging`. |
| [DISCORD_ACTIVITY_URLS.md](./DISCORD_ACTIVITY_URLS.md) | Portal URL mappings, ToS/Privacy, Interactions / Linked Roles checklist. |
| [DISCORD_SETUP.md](./DISCORD_SETUP.md) | Step-by-step Developer Portal setup, secrets, and how to test the Activity. |
| [SECURITY.md](./SECURITY.md) | Threat model notes: `JOIN` verification, JWT mode, rate limits, Supabase URLs. |
| [GAMEPLAY_V2_CHECKLIST.md](./GAMEPLAY_V2_CHECKLIST.md) | Gameplay iteration checklist. |
| [FRIENDS_ROADMAP.md](./FRIENDS_ROADMAP.md) | Friends / social roadmap notes. |
| [USER_FEEDBACK_BACKLOG.md](./USER_FEEDBACK_BACKLOG.md) | User feedback backlog. |
| [PORTFOLIO_HANDOFF.md](./PORTFOLIO_HANDOFF.md) | **Portfolio / agent handoff** — product summary, impressive technical angles, link placeholders, repo map. |

**Supabase:** apply SQL under [`../supabase/migrations/`](../supabase/migrations/) in numeric order (see README “Website auth” section).

**Cursor / AI:** architecture and conventions in [`.cursor/rules/`](../.cursor/rules/).
