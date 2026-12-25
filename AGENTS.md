# For every agent

Imposter is a party game: everybody gets a secret word, one of them a different one. It runs as a website and as a Discord Activity. The screens are loud, playful and a bit suspicious, never an office dashboard. **People play this. Leave it better or leave it alone.**

This page is the start. Then read the rules for the area you touch:

| You touch | Read first |
|---|---|
| `src/**` | [frontend](.cursor/rules/frontend.mdc) |
| A screen, a colour, anything that moves | [design](.cursor/rules/design.mdc) |
| Words players read, word packs | [content](.cursor/rules/content.mdc) |
| `server/**`, `workers/**` | [server](.cursor/rules/server.mdc) |
| Sign-in, keys, the database, what players may see | [security](.cursor/rules/security.mdc) |
| Anything that loads, repeats or stays open | [performance](.cursor/rules/performance.mdc) |
| Any behaviour at all | [testing](.cursor/rules/testing.mdc) |
| Versions, deploys, going back | [release](.cursor/rules/release.mdc) |
| A guide or a decision | [docs](.cursor/rules/docs.mdc) |

Each rule is written in one place only. Longer explanations are in [docs/](docs/README.md).

## Where things are

| Folder | What |
|---|---|
| `src/` | The page: React, Tailwind, shadcn/ui. `App.tsx` is the game, `screens/` one file per part of a round, `screens/site/` the website |
| `server/src/` | The game server. `room.ts` is one table, a Cloudflare Durable Object |
| `workers/` | Discord sign-in |
| `supabase/migrations/` | The database, optional: the game works without it |
| `gallery/` | Every component on one page |
| `tests/`, `e2e/` | Unit tests, and whole games in real browsers |

## Commands

```bash
npm install && npm install --prefix server
npm run dev:party      # the game server, in its own terminal
npm run dev            # the page
npm run gallery        # every component
npm run lint && npm run test:unit && npm run build
npm run test:e2e       # needs the game server
```

## What must stay true

1. **The server decides.** The page asks; it never works out a role, a vote or a winner by itself.
2. **Nobody learns a secret early.** A new field players receive before the result goes through `tests/role-leaks.test.ts`.
3. **It works without an account, without the database and without Discord.**
4. **It is free to run.** Nothing paid without Humza's yes.
5. **Old pages meet new servers.** Add fields, never rename them.

## A ticket, from start to end

Tickets are on [projects.humza.website](https://projects.humza.website), written `PRJ-123`.

1. **Claim it:** set it to in progress under your own name and write a comment. If somebody has it, ask them.
2. **Branch** from the newest `master`: `<your name>/prj-123-short-words`. One ticket or one group that belongs together.
3. **Build it, with its tests**, and update the guide that describes it.
4. **Open a pull request** with the ticket in its title. Fill in the template. Put its link in the ticket.
5. **Show that it works:** what you ran and what came out. CI draws the pictures.
6. **Merge** when `build` is green, squashed, then delete the branch ([docs/CI.md](docs/CI.md)). Start the subject with `[CF-Pages-Skip]` while deploys are on hold: a push to `master` puts the website live.
7. **Close it** with what shipped, the link, and what you did not check.

Humza has to decide something? Ask Humza directly. Do not leave the question in the ticket.

## Before you say "done"

- Lint, unit tests and build pass. You saw them pass.
- You used the change yourself, in a browser, on a small screen too.
- You read your own diff once more. Nothing in it is there by accident.
- What you did not check, you said. A guess is called a guess.

## Never

- Print, log or commit a key, a token or a password.
- Deploy without Humza's word for this batch.
- Force-push or rewrite `master`.
- Weaken a test, a limit or a rule to get green.
- Write `Humza said yes` without a real answer.
- Stop or change what another agent is running.
