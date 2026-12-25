# Installing, opening offline, and updates

**Installing.** After a finished round, the result screen offers to put the game on the home screen. It asks once, ever. iPhones and iPads cannot be asked, so they get the two taps to do it by hand. It never shows inside Discord or in the installed game (`src/lib/install.ts`).

**Offline.** `/sw.js` keeps a copy of the front page, the game, how to play, the practice round and the Daily Imposter. Without internet the game opens, says "You're offline", and offers practice. Playing with others always needs internet: nothing is queued or pretended. The copy is made four seconds after the page loads, so it never slows the first look. Nobody saving data gets one, and neither does Discord.

**Updates.** Pages always come from the internet first, so a new release reaches people on their next visit. A tab left open gets a "Fresh cards are here" notice, never during a round. Switching reloads the page and the seat is kept. The version before stays saved, for tabs still using it.

| File | What it does |
|---|---|
| `src/offline-worker.js` | What runs in `/sw.js` |
| `vite-plugin-offline.ts` | Picks the files to keep, and writes `/sw.js` with a new version for each build |
| `src/lib/offline.ts` | Starts it, and spots updates |

`npm run dev` has none of this. To try it, build and use `npx vite preview`.

## Switching it off

If a bad copy ever gets stuck, replace `src/offline-worker.js` with the lines below, delete the worker test in `tests/offline.test.ts`, and deploy. Browsers look for a new `/sw.js` on every visit.

```js
// __FILES__ '__VERSION__'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(caches.keys().then((names) => Promise.all(names.map((n) => caches.delete(n)))).then(() => self.registration.unregister()))
)
```
