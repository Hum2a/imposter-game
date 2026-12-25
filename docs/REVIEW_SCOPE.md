# For somebody checking our security

Most of the checks so far were written by the same hand as the code. This page is for a person or tool with fresh eyes. Results do **not** go in this public repository: send them as a [private report](https://github.com/Hum2a/imposter-game/security/advisories/new).

| Part | Start here | Look for |
|---|---|---|
| Game server | `server/src/index.ts`, `messages.ts`, `room.ts` | Seeing the word or the imposter early; acting as someone else; making a table fail for good |
| Sign-in worker | `workers/` | Signing in as someone else; using it from another site |
| Database | `supabase/migrations/`, `tests/database-access.test.ts` | Reading or changing another player's rows; made-up wins; `security definer` functions |
| Website | `src/`, `vite-plugin-headers.ts` | Running a script through a name, word, link or `?pack=`; what a saved sign-in is worth |
| Inside Discord | `src/hooks/useDiscord.ts`, `server/src/join-jwt.ts` | Sitting down under somebody else's Discord id (risk 1) |
| Building and deploying | `.github/`, `scripts/deploy.mjs` | A pull request that gets at a secret; a package that runs code |

**Known already:** the risks at the bottom of [THREATS.md](./THREATS.md).

**Try it on your own copy.** `npm run dev:party` and `npm run dev` start one, and the tests build a database. The live game is fine for reading and for your own tables. No flooding, and nobody else's data.

**Each finding:** what somebody can do, the steps, how bad ([INCIDENTS.md](./INCIDENTS.md)), and an idea for the fix. Critical and high ones are fixed and tried again before the game is advertised.
