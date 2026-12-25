# Word packs

Each pack is one text file in `server/src/packs`. `parsePack` in `server/src/word-packs.ts` explains the format. The words are British English and are not translated ([why](LANGUAGES.md#what-stays-in-english)).

## Adding pairs or packs

1. Add lines to the pack's file. Give each new word four one-word clues and an emoji. Bots and the daily puzzle use them.
2. For a new pack, add it to `WORD_PACKS` on the server and to `src/data/word-pack-options.ts`, with a name and hint in both locale files.
3. Run `npm run test:unit`. It refuses repeated pairs (in either order, in any pack), clues that give a word away, rude words and lists that do not match.

Changing packs also changes the daily puzzle.

## Ratings

Every pair has two digits from 1 to 3: how alike the words are, then how hard they are to know. They are our own judgement.

The host can play **Mixed**, **Easy** (well-known words that are not too alike) or **Tricky** (all the others). A pack with fewer than five pairs at a level plays all its pairs.

## No repeats

A room does not repeat a pack pair until every pair in play has been used. The host's own words are not part of this. The list of used pairs holds the current words, so it is never sent to players; the lobby only gets the number left.

## Votes on pairs

At reveal, players can call a pack pair too easy, just right or impossible. It never changes the score, and the host's own words cannot be voted on.

When the table moves on, the room signs the counts and the host's browser passes them to `record_pair_feedback`. This needs migrations `011` and `013` and the round result secret. Only counts are stored, with no players or rooms.

To find weak pairs, open the `v_worst_pairs` view in Supabase. It lists pairs with at least ten votes, worst first. Change their digits or remove them by hand; votes never change a pack on their own.

## Family and seasonal packs

- **Family packs** always block rude clues and custom words, whatever `WORD_PROFANITY_FILTER` says.
- **Seasonal packs** are suggested in the lobby during their season and can be picked all year. The daily puzzle leaves them out.

## Packs shared by players

The host can turn the pairs in the paste box into a code such as `BCDF-2345`, or a link (`/play?pack=BCDF-2345`). Anyone can open a code and preview the pairs, guests included. Sharing needs a signed-in player. It is only offered where Supabase is configured, and needs migration `014`.

- A pack has 3 to 200 pairs, and each player can share 20 packs. The database refuses rude words; its list must match `server/src/word-profanity.ts`, which a test checks.
- The owner can stop sharing at any time. Anyone else can report a pack. Three different signed-in players hide it from everyone but its owner.
- To review reports, open the `v_reported_packs` view in Supabase. In `shared_word_packs`, set `hidden` to true to take a pack down, or `hidden` to false and `reviewed` to true to keep it up.

The paste box checks each line as the host types. Broken lines, repeats and reversed repeats are skipped. Near-identical, rude and overlong pairs only get a warning.
