# Speed limits

Most people meet the game on a phone, through a friend's link. `npm run speed` checks that the front page and the game stay quick, and CI runs it on every pull request. Going over a limit fails the build.

Run it with a fresh build:

```bash
npm run build
npm run speed
```

It opens each page three times in Lighthouse, as a mid-range phone on slow mobile internet, and keeps the best run.

| | Front page | Limit | Game | Limit |
|---|---|---|---|---|
| Scripts | 164 KB | 172 | 284 KB | 295 |
| Styles | 20 KB | 22 | 20 KB | 22 |
| Fonts | 67 KB | 70 | 66 KB | 70 |
| Images | 0 KB | 30 | 0 KB | 30 |
| Main content appears | 2.3 s | 3 s | 3.7 s | 4.5 s |
| Lighthouse score | 97 | 88 | 86 | 75 |

Measured on 25 December 2026. Splitting the rounds and the account kit off took the game from 403 KB to 284. The body font (27 KB) took the font limit from 45 to 70: without it every device showed the game in different letters. Download sizes barely change between runs, so those limits are tight. Times depend on the computer, so they have more room.

The game is measured without its server, so what it times is the "can't connect" notice. This is a simulated phone, not a real one.

It also asks Lighthouse for accessibility and search marks on the front page, How to play, Daily and About. All must be 95 or more.

## How it stays small

- Every page is its own download (`src/Root.tsx`). The front page does not carry the game.
- The mascot on the front page is drawn in the page itself, so there is no picture to wait for.
- Fonts come from `@fontsource/<font>/400.css`, or `wght.css` for one with every weight, which says which letters each file is for. The `latin-*.css` files do not, and make everybody download every alphabet.
- The front page and the game name their next files in the HTML (`filesFor` in `vite-plugin-pages.ts`), so splitting the code does not cost a round trip.
- Other languages, Supabase and the Discord kit load when needed.
- The rounds (`src/screens/round.ts`), the result, and the Comfort and Sound menus are downloads of their own. The next screen is fetched while the browser is idle, so it is there before it is needed, and never while somebody is typing or for people who asked to save data.
- Lint refuses imports that would ship a library whole or twice (`eslint.config.js`). What each effect costs is in [EFFECTS.md](./EFFECTS.md).
- There are no photos or bitmaps on any page. The logo, the mascot and the faces are drawings (SVG), which are smaller than AVIF or WebP would be and sharp at any size. Discord profile pictures come from Discord as WebP or GIF, in the size asked for. Every picture states its width and height (`tests/share-same.test.ts`).

## Other people's code

| What | Why it is here | When it loads |
|---|---|---|
| Discord kit | Signs players in inside Discord | Only inside Discord, at the same time as the game |
| Supabase kit (55 KB) | Accounts, friends, saved words | Only for somebody signed in, or who opens a screen that needs it. Guests and Discord players never fetch it |
| Plausible | Page views, if switched on | After the page, and never in its way |
| web-vitals (3 KB) | The speed counts below | After the page has loaded |

Nothing from another address holds up the first paint. Our own counts are sent once, when the page is put away.

## Starting inside Discord

The game, the Discord kit and the connection to the table start together. The address already says which table it is, so the table is on its way while Discord is still signing the player in. An empty felt table shows before any script has run.

To see how long each step takes, open the browser tools in Discord and run `performance.getEntriesByType('mark')`: `discord-kit`, `discord-ready`, `discord-allowed`, `discord-signed-in` and `seat`. The goal is a seat within 4 seconds.

## Pressing and redrawing

`e2e/speed.spec.ts` runs in CI with the other browser tests, on a computer slowed down four times:

| | Measured | Limit |
|---|---|---|
| From opening the page to a seat | 1.6 to 2.5 s | 6 s |
| Slowest press in the lobby and the first clue | 112 to 176 ms | 300 ms |
| Components drawn again when somebody else gets ready | 104 | 120 |

Redrawing stays small because `shareSame` (`src/lib/share-same.ts`) keeps every part of the table that did not change, and the big settings sections (`LobbyWords`, `LobbyRules`) only draw when something in them did.

## Messages

Every change sends the whole table to everybody. That sounds wasteful, but browser and server compress it, and each message may refer back to the last ones. For a table of 12 (`tests/message-size.test.ts`, which also holds the limits):

| | Plain | Only the changed parts, plain | Whole table, compressed |
|---|---|---|---|
| Lobby | 2,823 bytes | 1,019 | **96** |
| Writing clues | 3,968 | 411 | **67** |
| Clues on the table | 3,969 | 173 | **93** |
| Voting | 3,989 | 1,962 | **53** |
| Result | 7,190 | 5,601 | **593** |

So partial updates would save almost nothing, and one lost piece would leave a phone showing a wrong table. We send the whole table on purpose. The compressed column is worked out with the same method. The local server agrees to compress. Whether Discord's own proxy does has not been checked.

An older page keeps working with a newer server, and is told to refresh when it cannot (`server/src/protocol.ts`).

## Real visitors

Each visit says once how it felt: good, fair or poor, for four things. Nobody is recognised, and people who ask not to be tracked are not counted ([DATA.md](./DATA.md)).

| | Good up to |
|---|---|
| `LCP`: the main content shows | 2.5 s |
| `INP`: a press answers | 0.2 s |
| `CLS`: things jump about | 0.1 |
| `SEAT`: a seat at the table | 4 s |

The goal is that 75 of 100 visits are good. `select * from v_speed_weekly;` in Supabase shows each week by screen and kind of device, and `v_speed_drops` what got worse. The daily alert fails, and GitHub sends an email, when something drops.

## On every pull request

- A comment says which downloads grew (`.github/workflows/bundle.yml`). To look yourself: `node scripts/bundle-report.mjs save now.json`, then `show now.json --modules`.
- Going over a limit in `scripts/speed-check.mjs`, `e2e/speed.spec.ts` or `tests/message-size.test.ts` stops the merge. The only way past is to raise the limit in the same pull request, where everybody sees it and the reason.

## When it fails

1. Read which line says `OVER`.
2. Scripts: a page imports something big it does not need at the start. Load it with `lazy()` or `import()`.
3. Fonts or images: a new file loads on the first screen.
4. If the extra size is worth it, raise the limit in `scripts/speed-check.mjs` and say why in the pull request.
