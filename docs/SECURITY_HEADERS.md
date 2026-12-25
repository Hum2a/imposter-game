# Security headers

Every page is sent with rules that tell the browser what it may load. The build writes them to `dist/_headers`, which Cloudflare Pages reads (`vite-plugin-headers.ts`). `vite preview` sends the same ones, so all browser tests run under them.

| Header | What it does |
|---|---|
| `Content-Security-Policy` | Runs only our own scripts, and connects only to the addresses this build uses: game server, Supabase, Discord sign-in and, if switched on, analytics. |
| `frame-ancestors` (part of the above) | Only Discord may show the game inside another page. |
| `Strict-Transport-Security` | Browsers use HTTPS for a year. Covers this address only, not subdomains. |
| `Permissions-Policy` | No camera, microphone, location, payment or USB. |
| `X-Content-Type-Options`, `Referrer-Policy` | Files are used only as what they are, and other sites do not see full addresses. |

## Good to know

- **The allowed addresses come from the build's settings.** A wrong `VITE_PARTYKIT_HOST` is both a wrong address and a blocked one. Change the setting and build again.
- **Using something from a new site** (a picture host, a font, a script)? Add it to `vite-plugin-headers.ts`, or the browser will block it. `e2e/security.spec.ts` opens the main pages and fails if anything is blocked.
- **Inline styles are allowed**, because positions and animations are set on the elements. Inline scripts are not. The one exception sets the theme before the page is drawn, allowed by its fingerprint, which the build works out.
- **In Discord**, the game comes through Discord's own address, which adds rules of its own. There, everything already goes through the page's own address.

## Check it live

```bash
curl -sI https://imposter-game.site/ | grep -iE "content-security|strict-transport|permissions|nosniff"
```

Then open the site and a table, start the Activity in Discord, and look for "Content Security Policy" in the browser console. There should be nothing.

## If it breaks the site

Remove `headersPlugin(...)` from `vite.config.ts` and deploy. The site then works without the policy. Browsers remember the HTTPS rule, which does no harm since the site has always used HTTPS.
