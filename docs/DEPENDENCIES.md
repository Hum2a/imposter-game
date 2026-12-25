# Package updates

Dependabot looks every Monday (GitHub Actions: monthly). `.github/dependabot.yml` sets this up:

- **Small updates** (minor and patch) come together in one pull request for the site and one for the game server.
- **React** and its types always move together. React refuses to start when `react` and `react-dom` differ.
- **Major versions** come alone, one pull request each.
- `@types/node` stays on 22, the version CI runs.

## Putting them in

1. **Small updates:** merge when CI is green. CI runs the unit tests, the browser tests and the speed limits.
2. **Major versions:** read the package's release notes first, look for what we use, then try the game by hand. Write in the pull request what was checked.
3. **Not wanted or broken:** close it and say why. Never leave one open for more than two weeks.
4. **One at a time.** Never merge them all in one go: when something breaks, you want to know which one did it.

Security fixes go in the same week, whatever day it is. `npm audit --omit=dev` shows what reaches players.

## Known and accepted

- **zod inside `@discord/embedded-app-sdk`** (high, no fix yet). It can use up memory on a huge message. It only reads messages from the Discord app around the game, never from other players. Look again when Discord releases a new kit.
