# Game modes

Rules as the server plays them. The server decides everything here; the lobby only asks.

| Mode | Setting | Needs | Default |
| --- | --- | --- | --- |
| Two imposters | `twoImposters` | 7+ players when the round starts | Off |
| Final guess | `finalGuess` | An imposter is caught | On |
| Category only | `categoryOnly` | Nothing | Off |
| Chaos rounds | `chaosRounds` | 3+ players, 3 normal rounds first | Off |
| Special roles | `roleDetective`, `roleJester`, `roleDecoy` | 4+ players | Off |
| Clue twists | `clueMutators` | Nothing | Off |
| Match length | `matchTarget` | Nothing | No limit |
| Series | `seriesRounds` | Nothing | Off |
| Talk before voting | `discussionSeconds` | Nothing | Off |
| Accused's last words | `defence` | Nothing | Off |
| Wheel of rules | `wheel` | Nothing | Off |
| Clues one at a time | `strictTurnOrder` | Nothing | Off |
| New pair each clue round | `newWordPairEachClueCycle` | 2+ clue rounds | Off |
| Next player hosts | `rotateHostEachRound` | Nothing | Off |
| Stakes | `wagers` | Points to stake | Off |

## Together

Everything may be on at once, with one exception: a match runs to a number of points **or** for a number of rounds. The server switches one off when the other is set. `tests/mode-matrix.test.ts` plays every pair of rules to a result, and `tests/random-play.test.ts` plays hundreds of random mixes and looks for leaks.

| Together | What happens |
| --- | --- |
| Two imposters + final guess | The one who was caught guesses. The other stays hidden until the reveal |
| Two imposters + category only | Both get the same category |
| Two imposters + special roles | All fit: seven players are enough for two imposters, three roles and two ordinary crew |
| Chaos rounds + special roles | A twisted round has no roles |
| Chaos rounds + final guess | A twisted round has no guess |
| Chaos rounds + points, series, stakes | A twisted round scores nothing, does not use up a round, and stakes come back |
| Jester + final guess | A jester voted out ends the round. Nobody guesses |
| Jester + stakes | Stakes come back when the jester wins |
| New pair each clue round + anything | Words, imposters and roles are dealt again |
| Clue twists + letters-only clues | Emoji only wins over letters only, for that clue round |
| Wheel + a rule that is on | The wheel never picks it |

**When a rule cannot work at this table**, the lobby says so next to its switch (`ruleNotes` in `src/lib/rules.ts`). The switch stays on, because more people may still come.

| Rule | Does nothing |
| --- | --- |
| Two imposters | Below 7 players: one imposter |
| Chaos rounds | Below 3 players |
| Special roles | Below 4 players. If more are on than fit, they are picked at random |
| New pair each clue round | With only one clue round |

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

## Chaos rounds

- Now and then a round is dealt with no imposter, or with everybody as the imposter. Nobody is told until the reveal, and the announced imposter count does not change.
- **How often:** a one in four chance, only after three normal rounds and at least one finished round in the room. After a twist, three more normal rounds must pass.
- **No imposter:** everyone has the crew word. Accusing anyone, or a majority skip, ends the round.
- **Everybody:** all players get the decoy word, or the category. Accusing anyone ends the round. A majority skip goes back to clues as usual. There is no final guess.
- There is no winner. The room record, match history and signed results are untouched.
- There are no ranked games. If they are ever added, chaos rounds must be off in them.

## Special roles

Each role has its own switch and goes to one random crew member. Only its owner is told before the reveal.

- **Detective:** crew. Told one player who is not an imposter. That player is never the decoy.
- **Jester:** has the crew word but wins only by being voted out. That round has no crew or imposter win and does not touch the record. In any other result the jester loses.
- **Decoy:** has the crew word but wins and loses with the imposters. Voting out the decoy is a wrong accusation. Match history counts them on the imposter side.
- At least two ordinary crew members always remain, so four players get at most one role with one imposter. If more roles are on than fit, they are picked at random.
- Chaos rounds are dealt without roles. A new word pair each clue round deals roles again.

## Presets

Quick, Classic, Chaos, Family and Hardcore live in `src/data/presets.ts`. Each one sets every rule in a single message. The lobby works out the active preset by comparing the room's rules to that table, so any change shows as Custom for the host and guests. A new setting must be given a value there or the build fails.

The host's browser remembers the last rules it used and applies them when it opens a new, empty room.

## Clue twists

- Every clue round gets one random extra rule, shown above the clue box before anyone writes, and again next to the clues. The same kind never comes up twice in a row.
- **Banned letter** and **first letter** are checked by the server. Accents do not get around them: é counts as e.
- **Emoji only** is checked by the server and skips the letters-only setting (`CLUE_STRICT_WORD`) on purpose.
- **Rhyme** cannot be checked reliably, so the table judges it. The rhyme words are English, like the word packs.
- Running out of time still counts as no clue, as in any round.

## Talk before voting

- With a length set, every vote starts with a discussion, whether the host moved on or somebody called the vote.
- Everyone gets an equal share of the time, in a fixed order from a random start. The order is a guide: nobody is muted.
- Anyone playing can go to the vote early.
- Six ready-made lines work without voice. Each player can send six per discussion.

## Pausing and extra time

- The host can pause any phase with a clock. Clues, votes and guesses wait, the time left stays as it was, and everyone sees that the table is paused.
- Pauses add up to at most five minutes a round; then the clock restarts by itself. It also restarts if the host's connection drops, because nobody else could.
- The host can add 30 seconds once per clue, talk and vote phase. In turn order it goes to whoever is writing. The defence and the final guess stay short.
- Players who drop keep their seat for 45 seconds. During a pause they keep it, and the 45 seconds start again afterwards.

## Voting

- You can change or take back a vote until everyone has voted. The last vote in closes the round at once.
- When the timer runs out, the votes on the server count. Anyone without one counts as a skip, including someone who took theirs back.
- A choice only counts once you press Confirm vote. The screen always says in words which vote the server holds.
- The round timeline shows each player's final vote, not the changes before it.

## Spectators' guesses

People who join mid-round can pick a suspect until someone is caught. Only they see the pick until the reveal; then everyone does. Rounds that score points also count towards the "Best spectators" table, which lasts until the game ends. It never affects players' points.

## Accused's last words

- When all votes are in, whoever leads gets 15 seconds for one line of up to 80 characters. A line with their own word in it is refused.
- Once they speak, or choose to say nothing, everyone has 10 more seconds. Votes can change up to three times each, and stay secret.
- That is at most 25 seconds, once per vote. Nothing restarts the clock.
- Votes are then counted again. If the accused is still level at the top, they stay accused. Other ties are settled at random, and the reveal says so.
- A skipped vote has no accused and no defence. The defence happens in chaos rounds too, so it gives nothing away.

## Wheel of rules

- When a round ends, the server picks one rule for the next round and everyone sees the wheel land on it. With reduced motion the wheel does not spin.
- The host can respin once. The second result stands.
- The rule lasts one round, then the room's own settings come back. The lobby always shows the room's own settings.
- It never picks a rule that is already on, the last round's rule, two imposters below seven players, or stakes when nobody has points.

## Match points

| Result | Who | Points |
| --- | --- | --- |
| Imposter caught | Each crew member (not the jester) | 2 |
| Wrong player voted out | Imposters and decoy | 3 |
| Imposter steals the round | Imposters and decoy | 2 |
| Imposter steals the round | The one who guessed, extra | 1 |
| Voted for an imposter | Crew and jester, whatever the result | 1 |
| Jester voted out | Jester only | 3 |

- Chaos rounds and abandoned rounds score nothing.
- With a match length set, the first to reach it wins. If several players pass it together, the highest wins and ties share it. The next round starts a new match.
- Points stay while a player is away. Back to lobby and End game clear them; the lobby shows the finished table as the last match.

## Series

- Pick a series of 3, 5, 7 or 10 rounds under Match length. It replaces the points target; a room has one or the other.
- Only scored rounds count, so a chaos round or an abandoned round does not use one up.
- After the last round, most points wins. Ties go to most rounds won, then most votes that hit an imposter. Players still level share the title.
- The table shows every round's standings and tie-break numbers. Like match points, it lasts until the series ends or the room goes back to the lobby.
- Any finished match or series can be copied as text or saved as a picture. Discord blocks downloads, so it offers only the copy.

## Stakes

- When voting for a player you may stake up to three points, never more than you have. Skipping cannot carry a stake, and a stake is never needed to vote.
- Crew and jester win the stake if they voted for an imposter. Imposters and the decoy win it if the wrong player is voted out. Otherwise it is lost.
- Stakes are returned if nobody is accused, the jester wins, or the round is a chaos round or abandoned.
- Other players' stakes are secret until the reveal.

## Bots

- The host can add up to five bots in the lobby and remove them there. "(bot)" is part of their name on every screen.
- A bot decides from the same redacted state a person in its seat would be sent (`server/src/bots.ts`). It never sees other clues, votes, stakes, roles or the other word early.
- Clues come from a small list per pack word. Custom words get vague clues, so bots are weaker there. Bots follow clue twists and may stake a point.
- Votes are a hunch about whose clue does not fit, with plenty of luck. A caught bot guesses the crew word from the clues and is often wrong.
- A bot is never the host. A room with only bots left closes its round and clears.
- Rounds with bots count for the room record and match points, but never for anyone's saved history or signed results.

## Daily Imposter

- `/daily` on the website: three tables a day, one pick each. Four seats clue the same word and one clues its partner from the pack.
- The puzzle comes only from the date (`src/lib/daily.ts`), so everyone gets the same one. The day changes at **00:00 UTC**. Changing the word packs or clue list changes that day's puzzle.
- The copied result has the puzzle number, score and squares. It never has names, clues or words.
- Streaks count finished days in a row, whatever the score. Guests keep them in their browser. Signed-in players also keep them on their account once `012_daily_results.sql` is applied.
- The answers are in the page's code. It is a puzzle for fun, not a ranking.
