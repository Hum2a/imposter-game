# Trying a pull request

Add the label **preview** to a pull request. A few minutes later a comment gives its address, and every push updates it.

| | |
|---|---|
| Website | `https://pr-<number>.imposter-game-f3k.pages.dev` |
| Game server | A worker of its own, `imposter-party-pr-<number>`, with its own tables |
| Accounts, history, totals | Off. A preview has no database address, so it cannot touch real data. |
| Check | A browser opens a table, adds two bots and starts a round |
| Ends | When the pull request closes, when the label comes off (that night), or after 7 quiet days |

Previews need the `CLOUDFLARE_API_TOKEN` repo secret ([DEPLOY_WORKFLOWS.md](./DEPLOY_WORKFLOWS.md)). Pull requests from forks never get one. All previews share the free plan's daily limits with the live game, so use the label only when somebody will look.

The page itself stays at its address until Cloudflare clears old deployments, but without its game server nobody can play there.

## Inside Discord

Never point the live Discord application at a preview. Use a second one for testing:

1. In the Discord developer portal, create an application and switch on Activities ([DISCORD_SETUP.md](./DISCORD_SETUP.md)).
2. Under URL Mappings, set `/` to `pr-<number>.imposter-game-f3k.pages.dev` and `/party` to the game server's address from the comment.
3. Start the Activity in a server of your own.

Signing in needs the client id of that application built into the page and a sign-in worker that knows its secret. Without them only the website can be tried, not the Activity.

## By hand

```bash
PREVIEW_URL=https://pr-12.imposter-game-f3k.pages.dev npx playwright test preview.spec
```
