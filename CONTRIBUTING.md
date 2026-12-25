# Contributing

Thanks for helping improve Imposter. This project is a **Discord Activity** plus **web/PWA** build: React (Vite), PartyServer realtime worker, Cloudflare Worker for OAuth, optional Supabase.

## Before you start

1. Read [`README.md`](./README.md) — prerequisites, env vars, and scripts.
2. For putting it live, use [`docs/DEPLOY.md`](./docs/DEPLOY.md).
3. How the code is organised, and the rules for each part, for people and agents alike: [`AGENTS.md`](./AGENTS.md).

## Local setup

```bash
npm install
npm install --prefix server
cp .env.example .env   # works as it is; keys are only for Discord and accounts
```

Terminal A — party worker:

```bash
npm run dev:party
```

Terminal B — Vite:

```bash
npm run dev
```

- **Normal local play:** use the in-app web profile / name controls.
- **`VITE_DISCORD_MOCK=1`:** fixed mock user; intended for Playwright / quick UI only (see README).

## Quality bar

```bash
npm run lint
npm run test:unit
npm run build
npm run speed
```

E2E (needs the party worker on `127.0.0.1:1999`, same as CI):

```bash
npm run dev:party   # separate terminal
npm run test:e2e
```

Server TypeScript:

```bash
cd server && npx tsc --noEmit -p .
```

## Pull requests

- What must pass, and the merge rules: [`docs/CI.md`](./docs/CI.md). To try one online: [`docs/PREVIEWS.md`](./docs/PREVIEWS.md).
- Keep changes focused; match existing patterns (see shadcn/ui usage in `src/components/ui/`).
- **Text:** every new line goes in all three files in `src/i18n/locales/`. A unit test checks.
- **Words:** follow [`docs/VOICE.md`](./docs/VOICE.md), in all three languages.
- **Components:** see them all with `npm run gallery`. A new one goes in `gallery/pieces.tsx`.
- **Looks:** a change to a screen needs new pictures ([`docs/LOOKS.md`](./docs/LOOKS.md)).
- **Word packs:** server ids in `server/src/word-packs.ts` must match `src/data/word-pack-options.ts`.
- Do not commit `.env`, `.env.deploy`, or secrets.

## Security

See [`docs/SECURITY.md`](./docs/SECURITY.md) and root [`SECURITY.md`](./SECURITY.md) for reporting and operational notes.
