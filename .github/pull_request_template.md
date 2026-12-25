## Summary

<!-- What does this PR change and why? -->

## How to test

<!-- e.g. npm run lint && npm run build; manual steps for Discord / PartyKit -->

## Looks

<!-- Only when a screen changed. What looks different, and why is it better? GitHub shows each picture before and after under "Files changed". docs/DESIGN_QA.md
Changing the logo, mascot, fonts or main colours? Add a line: Humza said yes: <where or when> -->

## Checklist

- [ ] `npm run lint` and `npm run build` pass at repo root
- [ ] `cd server && npx tsc --noEmit -p .` passes (if server TS touched)
- [ ] Screen changed: I looked at every picture, in every size, light and dark (docs/DESIGN_QA.md)
- [ ] No secrets or `.env` / `.env.deploy` files committed
- [ ] The guide that describes this is up to date

Server, sign-in or database touched ([rules](https://github.com/Hum2a/imposter-game/blob/master/.cursor/rules/security.mdc)):

- [ ] The server checks who sends and every field, and nobody learns a word, role or vote early
- [ ] New table or function: in `tests/database-access.test.ts`, with the least rights that work

Something loads, repeats or stays open ([rules](https://github.com/Hum2a/imposter-game/blob/master/.cursor/rules/performance.mdc)):

- [ ] `npm run speed` is within the limits
- [ ] Every listener, timer and socket ends, and every list has a largest size
- [ ] Runs on every message or frame: numbers before and after are above

Everywhere:

- [ ] i18n: new user-facing strings added to `src/i18n/locales/en.json` (and other locales if applicable)
- [ ] Word pack IDs match between `server/src/word-packs.ts` and `src/data/word-pack-options.ts` (if applicable)
