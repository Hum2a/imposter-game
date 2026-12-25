# The playground

[`@hum2a/playground`](https://playground.humza.website) is Humza's own archive of small HTML pieces.

**Where we use it:** one piece, `party-join-handoff`, on the About page. Nowhere else.

**How:** `vite-plugin-toy.ts` takes that one piece while building. The archive is half a megabyte, and it used to be downloaded whole by everybody who opened About. Now the piece adds about 5 KB to that page and the archive is only needed to build. It runs in a frame that cannot reach the game, and its script is named in the page's security rules ([SECURITY_HEADERS.md](./SECURITY_HEADERS.md)).

## Playground or our own?

| | Use |
|---|---|
| Anything a player presses, reads or needs in a round | Our own components. A frame cannot follow the theme, the language, the comfort settings or a screen reader's place on the page. |
| A decoration on a page of its own | A playground piece is fine: add it to `vite-plugin-toy.ts`. |

## Versions

It is fixed at exactly **0.1.0**.

**0.2.0 does not work** (checked 25 December 2026). Its `package.json` promises React components, `styles.css`, `/specimens` and `/catalog`, and none of those files are in the package: it was published with the build of 0.1.0. It needs a new release.

Once there is a good one:

1. The main entry then needs React. Take `getSpecimenFrameProps` from `@hum2a/playground/specimens` in `vite-plugin-toy.ts`.
2. `npm run build`, then `npx playwright test security`: the toy's script must still be allowed.
3. Look at `/about`, also with less motion.

The package has no changelog. Compare `docs/api.md` of both versions.
