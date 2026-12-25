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
| Scripts | 172 KB | 180 | 403 KB | 410 |
| Styles | 20 KB | 22 | 20 KB | 22 |
| Fonts | 67 KB | 70 | 66 KB | 70 |
| Images | 0 KB | 30 | 0 KB | 30 |
| Main content appears | 2.3 s | 3 s | 4.0 s | 5 s |
| Lighthouse score | 97 | 88 | 83 | 70 |

Measured on 25 December 2026. React 19.3 added about 11 KB, so the front page limit went from 170 to 180. The body font (27 KB) took the font limit from 45 to 70: without it every device showed the game in different letters. Download sizes barely change between runs, so those limits are tight. Times depend on the computer, so they have more room.

The game is measured without its server, so what it times is the "can't connect" notice. This is a simulated phone, not a real one.

It also asks Lighthouse for accessibility and search marks on the front page, How to play, Daily and About. All must be 95 or more.

## How it stays small

- Every page is its own download (`src/Root.tsx`). The front page does not carry the game.
- The mascot on the front page is drawn in the page itself, so there is no picture to wait for.
- Fonts come from `@fontsource/<font>/400.css`, or `wght.css` for one with every weight, which says which letters each file is for. The `latin-*.css` files do not, and make everybody download every alphabet.
- Other languages, Supabase and the Discord kit load when needed.

## When it fails

1. Read which line says `OVER`.
2. Scripts: a page imports something big it does not need at the start. Load it with `lazy()` or `import()`.
3. Fonts or images: a new file loads on the first screen.
4. If the extra size is worth it, raise the limit in `scripts/speed-check.mjs` and say why in the pull request.
