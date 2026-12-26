# Memory and battery

People play for hours on one phone, in one tab, often inside Discord. Nothing may pile up.

## What checks it

| Check | When | What it does |
|---|---|---|
| `tests/cleanup.test.ts` | Every pull request | Reads the source: whoever adds a listener, interval, animation frame, observer, object URL or socket also ends it in the same file. Files whose listeners last as long as the page are named there. Also: one copy of React, Motion, i18next and Supabase |
| `e2e/memory.spec.ts` | Every pull request | Plays two rounds, measures, plays four more, measures again. Then loses the connection nine times and expects one connection and one seat |
| `npm run soak -- 480` | Before a big release | Plays for that many minutes and writes `soak-report/report.md` |

What a page held after four more rounds with four bots, on 25 December 2026:

| | Before | After | May grow by |
|---|---|---|---|
| Memory | 9.0 MB | 9.4 MB | 1.5 MB |
| Things on the page | 1,158 | 1,158 | 250 |
| Removed but not let go | 0 | 0 | 60 |
| Listeners | 422 | 422 | 25 |
| Canvases | 1 | 1 | 1 |
| Connections, sound engines, intervals, object URLs | 1, 1, 3, 0 | 1, 1, 3, 0 | 0 |

To be sure the check works, an interval was left running on purpose. It failed, as it should.

**Long runs so far**, on 25 December 2026, with a page that plays round after round:

| Minutes | Rounds | What happened |
|---|---|---|
| 45 | 111 | Nothing grew. In round 92 the page stopped for 30 seconds or more, just after the clues were shown. **Cause unknown** |
| 94 | 267 | Nothing grew, no problems. Stopped early |

The run now writes down which function a stuck page is standing in (`stuck-N.txt` in the report). A whole night has not been played yet.

**When it fails**, the run has `what-grew.json` and a heap snapshot attached. Open the snapshot in Chrome's Memory tab and sort by "Retained size". `LEAK_ROUNDS=20 npx playwright test memory` makes a slow leak easier to see.

## Rules

- Whatever an effect starts, its return ends.
- One sound engine for the whole page (`src/sfx/engine.ts`). It sleeps while the tab is hidden or sound is off.
- A picture made for sharing is let go when its card closes (`ResultShare`), or ten seconds after a download.
- Saved lists have an end: rounds on this device, recent tables, days of the daily game. Error reports stop at five a tab. Counts are sent once and never queued.
- What somebody presses while offline is dropped, not kept for later: by then the round has moved on.
- A change of screen ends after 0.9 seconds at the latest, because the page takes no presses while it runs.
- There is no WebGL in the game. A canvas is only there while its effect is on the screen.

## Battery

- Nothing decorative runs in a hidden tab or off the screen. Frames stop with the tab, and each effect stops when it scrolls away.
- The page knocks on the server every 50 seconds (`src/lib/heartbeat.ts`), because Cloudflare hangs up on a silent line. Cloudflare answers by itself, so a sleeping table stays asleep. No answer in 8 seconds means the line is dead, and the page opens a new one. It also knocks when somebody comes back to the tab.
- A device that stutters, has little memory, or gets close to the browser's memory limit loses its decoration, never its seat (`src/lib/device.ts`, `comfort.ts`). The player can choose Full again. Only Chrome tells us how much memory is left.
- If the tab dies anyway, opening the game again gives the seat back: the seat key is on the device.

Not measured: battery use on a real phone over a long evening.

## The game server

- A table sleeps when nobody moves and forgets everything it did not save ([CAPACITY.md](./CAPACITY.md)).
- Whoever loses their line has 45 seconds, then the seat is cleared (`tests/sleep.test.ts`).
- A table with nobody in it for a day deletes everything it stored. Until 25 December 2026 it kept that forever.
- A shared replay deletes itself after a week.
- Sizes per message are in [SPEED.md](./SPEED.md).
