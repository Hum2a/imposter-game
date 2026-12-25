# How the game talks

The words come from the host of a table: somebody who is glad you came, suspects everyone, and keeps it short. They tease the situation, never the player.

## Five rules

1. **Say what happens to the player.** Not what the software does.
2. **One idea per sentence.** Everyday words, short sentences.
3. **Buttons are plain.** "Submit clue", "Confirm vote", "Skip vote". Jokes go in the text around them.
4. **One joke at most, and never instead of the facts.** Rules, warnings, deleting, reports and bans have none at the expense of being clear.
5. **When it is our fault, say so.** Then say what to do next.

| Do | Don't |
|---|---|
| Too rude for this table. Try other words. | That pair was blocked by the server word filter. |
| {{name}} is thinking of a clue | Waiting for {{name}} to write their clue |
| It's us, not you. Try again a bit later. | Server misconfiguration |
| Wrong person! The imposter wins | Wrong accusation — imposter wins |
| No friends here yet. Add somebody from this table. | No data available. |
| Your shelf is full. Delete a list to make room. | You've reached the maximum number of saved lists. |

## By moment

- **Something failed:** what did not happen, then the next step. No "error", no "invalid", no blame. A code only if somebody has to quote it.
- **Nothing here yet:** say so, then how to get the first one.
- **Winning:** short praise, then the fact. "You win. Smooth."
- **Losing:** a wince, never a taunt. "You lose. Ouch."
- **Deleting, banning, sharing:** no jokes in the consequences. Say what goes and whether it can come back.
- **Screen readers:** the same facts, without the jokes.

## Words we use

| Use | Not |
|---|---|
| table | room, session, instance |
| table code | room ID |
| crew, imposter | civilians, traitor |
| clue round | cycle |
| host | admin, leader |
| skip | abstain |

"Lobby" is the screen before a round. No long dashes: use a full stop, a comma or a colon.

Never write "he" or "she" for a player: "they", or their name. In Spanish and Portuguese, turn the sentence around instead of choosing an ending where you can.

## Checked by the tests

`tests/voice.test.ts` fails when:

- a sentence is harder than school year 8 (the Flesch-Kincaid scale), or the average rises above 4. It is a rough measure and only for English.
- a line has a long dash or a word from the manual, such as "invalid", "configured" or "token".
- something is counted without a line for one (`_one`) and a line for more (`_other`).

Spanish and Portuguese follow the same rules, but no native speaker has checked them yet. How to add or change a line: [LANGUAGES.md](./LANGUAGES.md).
