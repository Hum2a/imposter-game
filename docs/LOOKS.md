# Picture tests

CI takes a picture of the front page and every phase of a round (lobby, clue writing, the clues, discussion, vote, defence, final guess, result), in light and dark, on a phone, a computer, a television and in a small Discord panel. That makes 72. It also takes the clues in high contrast, and every component in the gallery (`npm run gallery`). If one differs from the saved picture, the `looks` job fails.

Nothing in them is random or moving. The real game server code makes one fixed table per screen (`e2e/looks-tables.ts`), the clock is stopped, the dice are fixed and motion is off. Up to 150 pixels may differ.

## When it fails

1. Open the CI run and download **looks-differences**. Each `-diff.png` marks in red what changed.
2. **Not meant to change?** You found a bug.
3. **Meant to change?** Accept the new pictures, look through them with [DESIGN_QA.md](./DESIGN_QA.md), and commit:

```bash
node scripts/save-looks.mjs
```

The saved pictures come from CI because letters are drawn differently on Windows and Mac. To see the screens on your own computer, set `LOOKS=1` and run `npx playwright test looks`. The first run saves pictures that Git ignores, and later runs compare with those.

The other themes and languages have no pictures. Contrast is checked for every theme in `tests/theme-contrast.test.ts`.
