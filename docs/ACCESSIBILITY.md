# Accessibility

What the game promises, and how to check it.

## Colour

Nothing depends on colour alone. Suspicion has a flame and a count, votes have names and counts, the imposter's bar is striped and labelled, picks have a tick, and wins and losses are written out. `tests/theme-contrast.test.ts` holds every table theme to WCAG AA.

## Keyboard

| Key | Does |
|-----|------|
| Tab | Next control. The first stop is "Skip to the game". |
| Enter | Presses a control. Turns your card over and back. Sends the clue. |
| Arrows | Move between suspects on the ballot (one tab stop for the whole ballot). |
| Esc | Closes the rules, the table menu or a question. |

There are no single-letter shortcuts: they clash with screen readers and voice control. When a new part of the round begins, focus goes to the new screen. `e2e/accessibility.spec.ts` plays a whole round with the keyboard.

## Screen readers

`src/components/Announcer.tsx` is the one place that reads out the game: each new phase, how many clues or votes are in, and the vote. Timers speak once, at ten seconds. Do not add another live region for these.

### Script to run by hand (NVDA with Firefox or Chrome, VoiceOver with Safari)

Use two browsers, or add bots in the lobby.

1. Open `/play`. Press Tab. Expect "Skip to the game, link".
2. Start a round. Expect "Round 1. Write your clue."
3. Find "Hold to peek" and press Enter. Expect the word, or that you are the imposter. Press Enter again. Expect it hidden.
4. Send a clue. Expect "1 of 3 clues in", then "Every clue is on the table."
5. Let a timer run down. Expect one warning at ten seconds and no ticking.
6. Call the vote. Expect "Time to vote." Tab to the ballot once and use the arrows. Expect each name and "radio button".
7. Confirm. Expect the count of votes, then "The votes are in" with names, then the verdict.
8. Open Rules, press Esc. Expect to be back on the Rules button.

Write down the date, the reader and anything that was silent, doubled or out of order.

| Date | Reader | Result |
|------|--------|--------|
| not run yet | | |

## Comfort settings

The "Comfort" button (game bar and front page) keeps its choices on the device (`src/lib/comfort.ts`).

- **Text size:** 100 to 150%. Everything is sized in `rem`, so the whole table grows. `e2e/comfort.spec.ts` plays a round on a phone at the biggest, widest setting and fails if anything sticks out.
- **Letters:** the table's own fonts, plain system letters, or OpenDyslexic (SIL Open Font Licence; only downloaded when chosen). Plus wider spacing.
- **Movement:** Full, Calm (cards still turn; no confetti, sparks, glows or magnets) or Still. A device set to reduce motion starts at Still.

New animation must ask `useStill()` when it carries meaning and `usePlain()` when it is decoration, or use Tailwind's `motion-safe:`, which follows the same setting. Do not read `prefers-reduced-motion` directly.
