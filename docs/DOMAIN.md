# The address

`imposter-game.site`, looked at on 25 December 2026, after the game went live.

| What | Found |
|---|---|
| Registrar | Namecheap. **Paid until 6 April 2027.** |
| Name servers | Cloudflare (`junade`, `mary`) |
| Website | Points to Cloudflare Pages, project `imposter-game` |
| `www` | Does not exist |
| Certificate | Google Trust Services, until 27 February 2027. Cloudflare renews it. |
| Encryption | TLS 1.2 and 1.3 work. 1.1 is refused. |
| `http://` | Sent to `https://` |
| HSTS | On, for a year (`vite-plugin-headers.ts`) |
| Email records | SPF, DMARC and an empty MX since 26 December 2026: this address sends and receives no email |
| Browser cache | "Respect Existing Headers" in Cloudflare, so `sw.js` is never kept |
| DNSSEC | Off |

## Forgotten addresses

An address that points to a service we no longer use can be taken over by a stranger. The whole list on 26 December 2026: the website, and the three email records below. Anything else in Cloudflare → `imposter-game.site` → DNS → Records should go, unless you know what it is for.

`imposter-game.pages.dev` belongs to somebody else. Ours is `imposter-game-f3k.pages.dev`.

## Email

The game sends no email from this address. Sign-in emails come from Supabase's own. But without records saying so, anybody can send email that seems to come from us. Three records stop that. They are in place:

| Type | Name | Content |
|---|---|---|
| TXT | `@` | `v=spf1 -all` |
| TXT | `_dmarc` | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s` |
| MX | `@` | `.` with priority 0 |

They must be changed before the address ever sends or receives email, for example for Supabase sign-in emails under our own name.

## Renewal

- Turn on **Auto-Renew** at Namecheap, and check that the card on it is valid.
- Every Monday the Domain workflow runs `npm run site:check -- --domain`. It fails, and GitHub emails the owner, from 45 days before the address runs out, or 10 days before the certificate does.

## Worth doing

DNSSEC stops forged answers about where the site is. Switch it on in Cloudflare → DNS → Settings, then copy the DS record to Namecheap. A mistake there takes the site offline, so do it on a quiet day.
