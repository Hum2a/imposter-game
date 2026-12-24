# Game modes

Rules as the server plays them. The server decides everything here; the lobby only asks.

| Mode | Setting | Needs | Default |
| --- | --- | --- | --- |
| Two imposters | `twoImposters` | 7+ players when the round starts | Off |
| Final guess | `finalGuess` | An imposter is caught | On |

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
