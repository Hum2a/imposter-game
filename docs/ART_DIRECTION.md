# Art direction

**The suspect table.** A card game on green felt, run like an interrogation. Cards have weight, evidence is typed and tagged, and verdicts are stamped. It should feel loud, playful and suspicious.

The values live in `src/index.css`. Use the names below, not raw colours.

## Colour

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `background` | pale felt | deep felt | the table |
| `card` | paper | darker felt | anything dealt onto it |
| `primary` | bottle green | tag yellow | the one main action, your word |
| `accent` | faded yellow | light felt | hover and selected |
| `stamp` | red ink | lighter red ink | verdicts and the imposter only |
| `tag` | evidence yellow | the same | clues, with `tag-foreground` on top |

Red means guilt. Do not use `stamp` for decoration, and use `destructive` for buttons that delete or remove.

The other themes in the menu keep their own palettes. Type, stamps, tags and motion are the same in all of them.

## Type

| Role | Font | Class |
| --- | --- | --- |
| Display | Alfa Slab One | `h1`, `h2`, `CardTitle`, or `font-display` |
| Evidence | Courier Prime | `font-mono`: room codes, clues, stamps |
| Everything else | the system font | default |

Both fonts come from our own server through `@fontsource`, so no outside font host is needed. That matters inside Discord, which blocks them. Both are under the SIL Open Font License. Each has one job: never set body text in either.

Alfa Slab One has a single weight, so do not add `font-bold` to it.

## Spacing and shape

- Steps of 4px. `gap-2` inside a control, `gap-4` between things in a card, `gap-6` between cards.
- Lay out with `flex flex-col gap-*`. The base styles for headings and paragraphs override `space-y-*`.
- Cards have a solid bottom edge (`--card-edge`) so they look like objects.
- Touch targets are at least 44px high.

## Motion

| Token | Length | Use |
| --- | --- | --- |
| `--motion-quick` | 150ms | hover, press, toggles |
| `--motion-card` | 300ms | a card or screen arriving |
| `--motion-beat` | 450ms | a verdict landing (`animate-stamp`) |

`ease-deal` overshoots a little, like a card sliding across felt. One big movement at a time. Put `motion-safe:` on every animation; with reduced motion the final state shows at once.

## Pieces

- `.stamp`: the result of a round.
- `.evidence-tag`: a clue somebody gave.
