<div align="center">

# Imposter

**Everyone gets the same secret word. Except one of you.**

A party word game for the browser and for [Discord Activities](https://discord.com/developers/docs/activities/overview).

[![Node.js](https://img.shields.io/badge/node-20.19%20%7C%2022.13%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**[Play](https://imposter-game.site)** · **[Guides](./docs/README.md)** · **[Contributing](./CONTRIBUTING.md)** · **[For agents](./AGENTS.md)** · **[Security](./SECURITY.md)**

</div>

Give a one-word clue that proves you know the word, without giving it to the imposter. Then vote.

- **Tables** by code, link or QR, public tables, bots, spectators and rematches
- **Modes and rules**: presets, extra roles, teams, discussion time, last words and a final guess ([how they work](./docs/GAME_MODES.md))
- **Alone**: a daily puzzle and a practice round, which also work offline
- **Afterwards**: awards, replays, badges, a private record and shareable results
- **For everyone**: English, Spanish and Portuguese, keyboard and screen reader support, table themes, text size and motion settings

## Run it on your computer

You need [Node.js](https://nodejs.org/) 20.19+, 22.13+ or 24+. No accounts or keys.

```bash
git clone https://github.com/Hum2a/imposter-game.git
cd imposter-game
npm install
npm install --prefix server
cp .env.example .env
```

Then, in two terminals:

```bash
npm run dev:party   # the game server, on port 1999
npm run dev         # the website
```

Open the address the second one prints, usually `http://localhost:5173`. To play against yourself, open the table's link in a private window, or add bots in the lobby.

**What is live:** the website, tables, accounts and saved records, at [imposter-game.site](https://imposter-game.site). The Discord Activity is built and waits for its portal settings ([what is left](./docs/DEPLOY.md#what-is-live)).

Discord sign-in, accounts and friends need keys of your own. `.env.example` explains each one.

## How it fits together

```mermaid
flowchart LR
  A[Discord Activity] --> Pages
  B[Web browser] --> Pages
  Pages[Website<br/>Cloudflare Pages] <--> Party[Game server<br/>one Durable Object per table]
  Pages --> Auth[Sign-in worker]
  Pages --> DB[(Supabase<br/>optional)]
  Party --> DB
```

The server decides everything. Each player is sent only their own word and role until the result.

| Folder | What is in it |
|---|---|
| `src/` | The website: React 19, Vite, Tailwind, shadcn/ui |
| `server/` | The game server: [PartyServer](https://github.com/cloudflare/partykit) on Cloudflare Workers |
| `workers/` | The Discord sign-in worker |
| `supabase/migrations/` | Database tables and functions, in number order |
| `tests/`, `e2e/` | Unit tests and browser tests |
| `docs/` | [Guides](./docs/README.md) |

## Commands

| Command | What it does |
|---|---|
| `npm run dev`, `npm run dev:party` | Website and game server for development |
| `npm run lint` | Code style |
| `npm run test:unit` | Rules, server and database tests |
| `npm run test:e2e` | Browser tests. Start `npm run dev:party` first |
| `npm run build` | Type check and production build |
| `npm run speed` | Size and speed limits, after a build |
| `npm run deploy` | Everything goes live ([how](./docs/DEPLOY.md)) |

## License

[MIT](LICENSE). If you run your own copy, change the name, the logo and the legal pages in `src/legal/`.

Built with [PartyServer](https://github.com/cloudflare/partykit), the [Discord Embedded App SDK](https://github.com/discord/embedded-app-sdk), [Cloudflare](https://developers.cloudflare.com/) and [Supabase](https://supabase.com/).
