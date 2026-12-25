# Discord setup (Humza does these clicks)

The repo already speaks Discord. This page is the part that cannot be done from code: the Developer Portal, the secrets, and a voice-channel test. Nothing in this checklist deploys or publishes the app for you. Commands are here so you can run them when you are ready.

The game is a **Discord Activity** (an embedded app in a voice channel), not a normal website iframe you paste into a channel. People in that voice channel share one party room. A `/imposter` slash command is optional and only launches the same Activity.

## What the code already does

| Piece | Where |
|-------|--------|
| Embedded App SDK (`ready` → `authorize` → token exchange → `authenticate` → participants) | `src/hooks/useDiscord.ts` |
| Token exchange `POST /api/token` with `{ code }` → `{ access_token }` | `workers/discord-oauth-token.ts` (production), `vite-plugin-discord-token.ts` (local) |
| Optional join JWT `POST /api/party-jwt` | same Worker |
| Slash command `POST /api/interactions` (Ed25519) | same Worker, `workers/discord-interactions.ts` |
| Activity WebSocket goes to the iframe host at `/party/parties/main/<room>` so Discord’s `/party` proxy can reach the PartyServer worker | `src/lib/partykit-host.ts` |
| Register `/imposter` | `node scripts/register-discord-commands.mjs` |

Scopes the Activity asks for: `identify`, `guilds.members.read`, `rpc.activities.write` (the player's Discord status: phase, round and player count, never a word, name or role).

## 1. Create the application

1. Open [Discord Developer Portal](https://discord.com/developers/applications) → **New Application**. Name it **Imposter**.
2. **General Information**
   - Copy **Application ID**. This is `DISCORD_CLIENT_ID` and `VITE_DISCORD_CLIENT_ID`. They must be the same value.
   - Copy **Public Key**. This is `DISCORD_PUBLIC_KEY` (Worker only, not a `VITE_` variable).
3. **Installation**
   - Turn on **Guild Install** so you can add it to your server.
   - User install is optional.
4. **OAuth2**
   - Copy the **Client Secret** once. This is `DISCORD_CLIENT_SECRET`. It never goes in a `VITE_` variable or in git.
   - Add a redirect `http://127.0.0.1` if the portal demands at least one redirect. The Activity itself does not use that redirect; the Embedded App SDK finishes OAuth inside Discord.
   - If you also want **Sign in with Discord** on the website, add your Supabase callback URL here as well (Supabase → Authentication → Providers → Discord shows the exact callback). That is separate from the Activity.
5. **Bot** (only if you want `/imposter`)
   - **Bot** → **Reset Token** and store it as `DISCORD_BOT_TOKEN`.
   - You do not need privileged intents. The command is an HTTP interaction, not a Gateway bot.

## 2. Enable Activities and URL mappings

1. In the left nav open **Activities** (some layouts call this **Embedded App** / **URL Mappings**). Enable the Activity.
2. Set a name, short description, and icon you are happy to see in the voice-channel launcher.
3. Under **URL Mappings**, add these rows. **Target is the hostname only. No `https://`.** Put the longer prefixes **above** `/`.

   | Prefix | Target |
   |--------|--------|
   | `/api/token` | Worker host, e.g. `imposter-discord-oauth.<your-subdomain>.workers.dev` |
   | `/api/party-jwt` | Same Worker host (only if you turn on join JWTs) |
   | `/api/interactions` | Same Worker host (only if you want the slash command) |
   | `/party` | Party worker host, e.g. `imposter-party.<your-subdomain>.workers.dev` |
   | `/` | Cloudflare Pages host, e.g. `imposter-game.pages.dev` or your custom domain |

   `/party` is required. Inside Discord the game opens its WebSocket on the Activity origin (`https://<APPLICATION_ID>.discordsays.com/party/parties/main/<room>`). Discord strips the `/party` prefix and forwards `/parties/main/<room>` to the party worker. The worker also accepts the path if the prefix is still on it. A direct `wss://…workers.dev` connection from inside the Activity is blocked by the Activity CSP (`blocked:csp`).

4. **Activities → Settings**: enable the platforms you care about (desktop is enough to test).
5. **Terms of Service URL** and **Privacy Policy URL** (under the app’s settings, not the mapping table):

   - `https://<your-pages-domain>/terms`
   - `https://<your-pages-domain>/privacy`

   Open both in a browser before saving them. They only exist after the Pages site is deployed.

6. Leave **Interactions Endpoint URL** empty until section 5. Leave **Linked Roles Verification URL** empty.

## 3. Put secrets where they belong

Local play (`npm run dev` + `npm run dev:party`), in `.env` (gitignored, copied from `.env.example`):

| Name | Where it is read |
|------|------------------|
| `VITE_DISCORD_CLIENT_ID` | Browser bundle. Application ID. |
| `VITE_PARTYKIT_HOST` | `localhost:1999` for the local party worker. Hostname only. |
| `DISCORD_CLIENT_ID` | Vite dev token plugin. Same Application ID. |
| `DISCORD_CLIENT_SECRET` | Vite dev token plugin. |
| `DISCORD_PUBLIC_KEY` | Not used by Vite. Needed on the Worker for `/api/interactions`. |
| `DISCORD_BOT_TOKEN` | Only `scripts/register-discord-commands.mjs`. |
| `VITE_DISCORD_TOKEN_URL` | Leave empty locally. The dev server serves `/api/token`. |

Production (when you choose to deploy — not part of this change), in `.env.deploy`:

| Name | Where |
|------|--------|
| `VITE_DISCORD_CLIENT_ID` | Pages build |
| `VITE_PARTYKIT_HOST` | Pages build. Production party worker hostname, no scheme. |
| `VITE_DISCORD_TOKEN_URL` | Pages build, full Worker URL ending in `/api/token`. Used by the **website**. The Activity ignores it and posts to `/api/token` on the Discord proxy. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_PUBLIC_KEY` | Worker secrets (`npm run deploy:worker` pushes them if they are set) |
| `DISCORD_REDIRECT_URI` | Only if token exchange returns `invalid_grant` and names a redirect. Set the same URI in the portal and in `.env.deploy`. |

Also mirror the public `VITE_*` values into `wrangler.toml` `[vars]` if Pages builds from git. That file already has placeholders; do not commit a new client secret into it.

## 4. Install it on your server and test the Activity

1. OAuth2 → **URL Generator**. Scope `applications.commands` if you want the slash command. For the Activity itself, use the portal’s **Installation** → install link, or add the app to your server from the app’s install flow.
2. In the Discord desktop app, turn on **User Settings → Advanced → Developer Mode**.
3. Join a voice channel in that server.
4. Click the Activities rocket in the voice controls and launch **Imposter**.
5. DevTools on the Activity iframe (not the outer Discord window):
   - `POST` to `/api/token` returns **200** and JSON with `access_token`.
   - The WebSocket is `wss://<APPLICATION_ID>.discordsays.com/party/parties/main/...`, not the raw `workers.dev` host.
   - Two Discord accounts in the same voice channel should see the same lobby.
6. If the iframe is blank, the `/` mapping target is wrong or Pages has no build. If auth fails with `blocked:csp`, something is still calling a raw workers.dev URL from inside the Activity. The socket host must stay on `discordsays.com`.

Local Activity against `localhost:5173`: in the portal set an **URL mapping override** / application URL override to `http://localhost:5173` (Discord’s label varies). Run `npm run dev:party` and `npm run dev`. Vite proxies `/party` to `127.0.0.1:1999` and `/api/token` is the dev plugin. Put the client id and secret in `.env` first.

## 5. Optional slash command

Do this only after the Worker is deployed somewhere Discord can reach. Saving the endpoint pings it; a machine that is not deployed will fail that save.

1. Deploy the Worker yourself (`npm run deploy:worker`) with `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, and `DISCORD_PUBLIC_KEY` set. This repo change does not run that.
2. Map `/api/interactions` to that Worker host (section 2).
3. Portal → **General Information** or **Interactions** → **Interactions Endpoint URL**:

   `https://<worker-host>/api/interactions`

   Discord sends a ping. The Worker checks the Ed25519 signature and answers. If you see 401, the public key does not match this application. If you see 503, `DISCORD_PUBLIC_KEY` is missing on the Worker.

4. Register the command (guild is instant; omit `DISCORD_GUILD_ID` for a global command that can take up to an hour):

   ```bash
   DISCORD_CLIENT_ID=your_app_id \
   DISCORD_BOT_TOKEN=your_bot_token \
   DISCORD_GUILD_ID=your_server_id \
   node scripts/register-discord-commands.mjs
   ```

5. Run `/imposter`. Discord opens the game straight away. If a game is already on in that channel, you join it.

## 6. Listing to review

Only the owner can put these in the portal. Read them first: this is what strangers see.

| Portal field | Suggested |
|--------------|-----------|
| Name | Imposter |
| Description | Everyone gets a word. One of you got a different one. Give a clue, spot the liar, and try not to be voted out. Three or more players, about five minutes a round. |
| Tags | party, social deduction, word game, multiplayer, casual |
| Icon | `brand/discord-icon-1024.png` |
| Activity cover | `brand/discord-cover-1024x576.png` |
| Terms, privacy | `https://imposter-game.site/terms`, `https://imposter-game.site/privacy` |

## 7. What you do not need

- A Gateway bot process. The slash command is HTTP only.
- Linked Roles.
- `JOIN_VERIFY=true` for a first test. Turn it on later if the party worker is on the public internet; it checks the Discord token on `JOIN`. See `docs/SECURITY.md`.
