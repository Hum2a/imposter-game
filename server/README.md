# Party worker

Authoritative game rooms for Imposter. This used to be a hosted PartyKit project. It is now a [PartyServer](https://docs.partykit.io/guides/migrate-to-partyserver/) Durable Object on Cloudflare.

- Room class: `src/room.ts` (`ImposterRoom`)
- Worker entry: `src/index.ts` (`routePartykitRequest`, Discord `/party` rewrite, origin check)
- Wrangler config: `../wrangler.party.toml` (binding `Main` → `/parties/main/:room`)

```bash
# from the repo root
npm install
npm install --prefix server
npm run dev:party
```

Dev listens on `127.0.0.1:1999`. Deploy with `npm run deploy:party` from the repo root (reads `.env.deploy`, including `CLOUDFLARE_ACCOUNT_ID`).
