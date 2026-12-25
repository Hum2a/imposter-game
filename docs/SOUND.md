# Sound and buzz

Everything you hear is made in the browser from a few small instruments (`src/lib/synth.ts`). There are no audio files, so there is nothing to download and nothing to license: every note was written for this game.

## Rules

- Off until the player turns it on. The choice is kept in this browser.
- Nothing starts before the first press, because browsers and Discord block it. Everything stops while the tab is hidden.
- Never the only signal. Each sound and buzz has something to see as well.
- A theme changes the pitch, not the tune.

## Moments

| Cue | When | Sound | Buzz | What you see |
| --- | --- | --- | --- | --- |
| `join` | Somebody sits down | Two rising plucks | | Their chair pops in |
| `clue` | You send a clue | A card slides | long, short | Your clue is locked in |
| `flip` | A clue or a verdict card turns | A flick | tiny | The card turns |
| `suspicion` | You suspect somebody | A raised eyebrow | three light taps | Their card heats up |
| `vote` | You vote | A rubber stamp | one firm press | The stamp lands |
| `round` | The next part starts | Three rising plucks | | The felt banner |
| `reveal` | The verdict starts | A drum roll | two light, one long | The felt banner |
| `win` / `lose` | The verdict lands | A fanfare, or four sad notes | rising, or falling | Confetti, or a cracked card |
| `warn` / `tick` | Ten seconds left, then each of the last five | Two pings, then a tick | double, then tiny | The ring turns red and beats |

Buzzing has its own setting: off, subtle or strong. It works with the sound off. It starts off for people whose device asks for less motion. iPhones do not let web pages buzz, so the setting is hidden there.

## Music

`src/lib/music.ts` holds four loops as lines of note names: `lounge` (lobby), `sneak` (writing), `talk` (clues are out) and `tense` (voting, defence, last guess). They fade into each other over 1.4 seconds. The verdict gets silence, then the lounge comes back.

To write a tune, change the lines there. `npm run test:unit` checks that every line is 32 steps long and in range.
