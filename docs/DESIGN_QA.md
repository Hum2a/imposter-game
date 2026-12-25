# When a screen changes

Machines check that nothing broke. This page is for the part they cannot judge: does it still look like our table?

## What is checked for you

| What | Where |
|---|---|
| Every phase, in light and dark, on a phone, a computer, a television and in Discord (72 pictures) | `looks`, [LOOKS.md](./LOOKS.md) |
| Every component, hovered and focused buttons, high contrast | `looks` |
| Only our own colours and layers: no hex colours, no Tailwind palette, no loose `z-10` | `npm run lint` |
| Text stands out enough in every theme | `tests/theme-contrast.test.ts` |
| Nothing sticks out sideways, and fingers can hit every button | `e2e/surfaces.spec.ts` |
| Plain, short lines in the game's voice | `tests/voice.test.ts`, [VOICE.md](./VOICE.md) |

## Before and after

When a picture changes, the pull request holds the new one. GitHub shows both under **Files changed**: pick **Swipe** or **Onion skin** above the picture. So nobody has to paste screenshots.

Write what looks different, and why it is better, under **## Looks** in the description. CI asks for it whenever a picture changed.

## Look at each picture and ask

1. Can you tell in two seconds whose turn it is and what to do?
2. Is one thing clearly the most important? If two things shout, turn one down.
3. Does it look like a card table at night, or like office software? ([ART_DIRECTION.md](./ART_DIRECTION.md))
4. Is anything cut off, squeezed, or alone on a line? Look at the phone and at Discord first.
5. Does it work with the longest name, 20 players and one clue missing?
6. Spanish and Portuguese run longer. Open one of them.
7. Did anything change that you did not mean to change?
8. With motion off, does it still make sense?

Send it back if any answer is no. "The tests pass" is not an answer.

## Only Humza decides

Some things are how people know the game: the logo and Shifty, the icons, the link picture, the fonts and the main colours (felt, wood, cards, the main button).

1. Make the change on a branch, so there are pictures to look at.
2. Send Humza the before and after and ask for a yes or a no. Say what it costs to change back.
3. Put the answer in the description, on its own line: `Humza said yes: <where or when>`.

CI fails without that line. It cannot tell whether it is true, so never write it without a real answer.
