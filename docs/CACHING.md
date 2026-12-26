# What browsers keep

| File | Rule | Why |
|---|---|---|
| Pages (`/`, `/play`, every address) | Keep, but ask first | A deploy reaches people on their next visit. |
| `/assets/*` | Keep for a year, never ask | The name changes with the contents. |
| `/sw.js` | Ask first | It decides what the offline copy holds ([OFFLINE.md](./OFFLINE.md)). |
| Icons, pictures, `manifest.webmanifest`, `robots.txt` | Cloudflare's default. On our address that is up to 4 hours. | They rarely change, and nothing breaks if an old one shows. |
| A file in `/assets/` that is gone | 404, never kept | See below. |
| Answers from the game server | Never kept, except switches (1 minute) | They change all the time. |

The rules are in `vite-plugin-headers.ts`, which writes them to `dist/_headers`.

Languages and the list of word packs are part of `/assets/`, so they are fetched once and again only when they change. The words themselves never leave the game server.

## After a deploy

- **Nothing needs clearing.** Cloudflare Pages drops its own copies with each deploy. Do not add a Cache Rule for this site in Cloudflare: it would sit in front of Pages and could serve old pages.
- **A page left open** may ask for a file that is gone. It gets a 404, reloads once by itself (`src/main.tsx`) and has the new version. The offline copy also holds the version before. Open tabs get a "Fresh cards are here" notice.
- **`assets/404.html` matters.** Without it, Pages answers with the front page and status 200, and browsers kept that as if it were the script. Never put a `404.html` at the top level: every address but the front page would stop working.

## Check it live

`npm run site:check` looks at a page, a script, a missing script and `/sw.js`. The Deploy workflow runs it with `--dist`, which also checks that visitors get the build just made. Cloudflare needs a moment to switch, so it looks for up to a minute. Cloudflare's bot protection turns GitHub's machines away, so there it looks at the `pages.dev` address of the same build.

If it says `/sw.js` or a page is kept, open Cloudflare → `imposter-game.site` → Caching → Configuration and set **Browser Cache TTL** to **Respect Existing Headers**. The default of 4 hours overrules shorter times.
