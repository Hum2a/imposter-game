# Imposter — audit and roadmap

Audit date: 2026-12-10, starting from `master` after Dependabot rollup #23 (`a34cc8f`).

This is a party word game (crew share a secret word, one imposter has a different word). It is already a working realtime app, not an empty scaffold. The gaps below are what still kept it from feeling finished: a website around the table, a few rules bugs, tests for the rules, Discord steps only Humza can click, and a UI that still reads like a settings panel.

## What the game is

- **Client:** Vite + React 19 + TypeScript, Tailwind v4, shadcn/ui. Screens live in `src/screens/`.
- **Realtime:** PartyServer `ImposterRoom` (`server/src/room.ts`) on the party worker. One room string = one table. Web rooms are `lobby-{CODE}`. Discord rooms are the activity instance id, optional `__CODE` suffix.
- **Phases:** `lobby` → `clue_write` → `clue_reveal` → `voting` → `reveal`, then next round or back to the lobby. Majority **skip** returns to clues with the same words. A wrong accusation ends the round for the imposter. Catching the imposter wins it for the crew.
- **Clients:** Discord Activity (Embedded App SDK + Worker `POST /api/token`) and the open web (guest id in localStorage, optional Supabase profile).
- **Already in good shape:** word packs, custom next-round words, clue timer + vote timer, suspicion, spectators for mid-round joins, 45s disconnect grace, sound, haptics, English/Spanish, Playwright smoke + one game-flow spec, CI (lint, build, server `tsc`, e2e).

## What was broken or missing

| Area | Finding |
|------|---------|
| Website | `/` dumped every web visitor straight into a lobby. No landing, about, or how-to-play page. Unknown paths rendered the game. Terms and privacy existed. |
| Routing | Hand-rolled `if` in `Root.tsx` for two legal pages only. `docs/DISCORD_ACTIVITY_URLS.md` still claims `public/_redirects`, which the Vite config deliberately does not use (Cloudflare Pages SPA fallback already serves `index.html`). |
| Vote resolution | If every vote was missing or not a real player, the room entered **reveal** with `winner: null` and showed the imposter. That spoils the round. Majority skip itself was correct (`skipCount * 2 > n`). |
| Rules tests | Win/lose, skip, ties, clue validation, and host rotation lived only inside the room class. No unit tests. |
| Small tables | Solo start is allowed (and e2e depends on it) but the lobby never said that 3+ is the real game. |
| Crashes | No React error boundary. A thrown screen was a blank iframe. |
| Discord | SDK, token Worker, dev Vite plugin, URL notes, and env examples already exist. Portal steps were split across README, launch plan, and URL notes, and Activity metadata / token exchange were still unchecked in the launch plan. No single `docs/DISCORD_SETUP.md`. No interactions handler for a slash command. Nothing here should be deployed from this work. |
| UI | Functional shadcn layout, half-finished personality. Not yet using `@hum2a/playground`, React Bits, or motion-heavy game UI. `server/src/client.ts` still has a “make this more interesting” note (PartyKit’s default debug client, not the game). |
| Role leak | Every socket received the full `players` map, including `isImposter`, plus both secret words. A modified client could read who the imposter was before reveal. |
| Friends / extra modes | Friends graph and strict turn order stay deferred (`docs/FRIENDS_ROADMAP.md`, `docs/USER_FEEDBACK_BACKLOG.md`). |

## Checklist

### Finish the table (PR 1)

- [x] Landing, about, how to play, and a real 404, with `/play` and `?room=` still entering the game.
- [x] Discord Activity and `VITE_DISCORD_MOCK=1` keep loading the game from `/` (e2e and the iframe).
- [x] How-to-play link in the game shell. Home link on legal pages.
- [x] Empty or invalid vote tallies return to clue writing instead of revealing the imposter.
- [x] Pure rules in `server/src/game-rules.ts` with `npm run test:unit` in CI.
- [x] Lobby copy for tables smaller than 3.
- [x] Error boundary around the app.
- [x] Lint, typecheck, unit tests, and build stay green.
- [x] Each socket receives only that player's role and word. Both words and every imposter flag are public only in `reveal`.

### Discord, in code only (PR 2)

- [x] One portal runbook: `docs/DISCORD_SETUP.md` (app, Activities, URL mappings, OAuth2, secrets, how to test in a server).
- [x] Env examples cover every variable the Activity and Worker need, with no real secrets.
- [x] Interactions endpoint on the existing Worker so a `/imposter` command can point people at the Activity, plus a register script Humza runs himself.
- [x] Activity WebSocket uses the Discord proxy path `/party` (a direct workers.dev socket is blocked in the iframe). Vite dev proxies that path to the local party worker.
- [x] Correct the stale `_redirects` note.
- [x] Do not deploy, merge, or publish.

### Make it feel like a game (PR 3)

- [x] `@hum2a/playground` on the landing page, about page, and reveal. `0.1.0` is on npm and is imported normally. It exports specimen data and iframe props, not React components, so the specimens stay in sandboxed frames. React Bits and Magic UI are the React components in the real UI.
- [x] React Bits across the shell and screens (aurora, particles, blur / gradient / shiny / decrypted / fuzzy text, star border, spotlight, pixel cards, click sparks, magnet, true focus, text pressure, letter glitch), plus Magic UI border beam and Motion.
- [x] `AGENTS.md` and `.cursor/rules/imposter-shadcn-ui.mdc` require fun, game-like UI from those libraries.
- [x] Reduced motion stays inside the React Bits components and playground iframes. Splash cursor stays off the live table and the Discord iframe.
- [x] Before and after screenshots on the PR.

### Left for later (not this pass)

- [ ] Friends graph (`docs/FRIENDS_ROADMAP.md`).
- [ ] Strict turn order and other rule presets.
- [ ] Production Discord portal clicks and Cloudflare deploys — Humza only.

### Keeping secrets secret

`tests/role-leaks.test.ts` plays the same round twice with only the secret changed and requires everybody else to receive exactly the same bytes: other players, late arrivals, people coming back, second tabs, sockets that never joined, the invite preview, and after a server restart. It also lists every field a player may be sent before the result, so a new one fails until somebody has decided whether it gives anything away. It runs with the unit tests, which CI needs to pass before a merge.
