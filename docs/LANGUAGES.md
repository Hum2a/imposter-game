# Languages

English, Spanish and Brazilian Portuguese. The player's saved choice wins, then the first of their browser's languages we speak. English comes with the page; the others are fetched when needed, and if that fails the game stays in English.

The picker is in the front page header and the game bar, with every language named in its own words.

## Adding or changing words

1. Write the English line in `src/i18n/locales/en.json`, and the same key in every other file there.
2. Run `npm run test:unit`. `tests/locales.test.ts` lists every missing, empty, extra or unused line, and any translation that lost a `{{value}}` or a tag. CI runs it too, so a language cannot fall behind.
3. `e2e/i18n.spec.ts` plays a round in each language on a phone and fails if English is left on a screen or anything sticks out.

## Adding a language

Add its code to `LANGUAGES` in `src/i18n/languages.ts` and `TABLE_LANGUAGES` in `server/src/table-list.ts`, its file to `FILES` in `src/i18n/config.ts`, its name under `lang` and `tables` in every file, and a list of guest names in `src/lib/guest-names.ts`.

## What stays in English

- **Word packs, bot clues and the daily puzzle.** Each pair is chosen for how alike the two words are, and rated for it; a translated pair is often a different game. Packs in another language should be written by somebody who speaks it. Until then the lobby tells Spanish and Portuguese tables to use their own pairs, which can be shared as a pack code.
- **The terms and privacy pages.** A translation of a legal page needs a proper review.
- **The crash screen**, so it can show even when the words fail to load.

## Words we use

| English | Spanish | Portuguese |
| --- | --- | --- |
| crew | equipo | equipe |
| imposter | impostor | impostor |
| host | anfitrión | anfitrião |
| clue | pista | dica |
| skip | pasar | pular |

The Spanish and Portuguese were written by an AI and read through on every screen, but not yet by a native speaker.
