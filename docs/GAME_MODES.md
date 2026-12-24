# Game modes

Rules as the server plays them. The server decides everything here; the lobby only asks.

| Mode | Setting | Needs | Default |
| --- | --- | --- | --- |
| Two imposters | `twoImposters` | 7+ players when the round starts | Off |
| Final guess | `finalGuess` | An imposter is caught | On |
| Category only | `categoryOnly` | Nothing | Off |

## Two imposters

- Both imposters get the same decoy word. Neither is told who the other is, or shown their role, before the reveal.
- Everyone is told there are two.
- **Vote:** the player with the most votes is accused, as usual. If they are either imposter, the crew wins. If not, the imposters win. One accusation ends the round.
- **Skip:** a majority skip goes back to clues with the same words and imposters.
- **Leaving:** the round goes on while one imposter is still in. If both are gone it is void.
- With fewer than seven players the round is played with one imposter, even if the setting is on.

## Final guess

- Setting `finalGuess`, on by default, any table size.
- When the vote catches an imposter, that player has 20 seconds and one guess at the crew word. Everyone sees who was caught. The crew word, the ballots and any second imposter stay hidden from them.
- **Right:** the imposters win and the round counts as a steal as well as an imposter win.
- **Wrong or out of time:** the crew keeps the win.
- Capitals, accents, spaces, punctuation and a leading "the", "a" or "an" do not matter. Spelling does.
- If the caught imposter leaves, the crew keeps the win.

## Category only

- Imposters get a category instead of a decoy word. The decoy is not dealt at all, so nobody receives it.
- The crew know the mode is on but do not see the category until the reveal.
- Pack pairs have a category in `server/src/word-packs.ts`. For their own words the host can type one; without it the imposter is told there is none. A category equal to the crew word is refused.
- Clues, votes, final guess and winning are unchanged. Works with two imposters, who get the same category.
