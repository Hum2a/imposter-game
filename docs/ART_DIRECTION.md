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

| `felt`, `felt-dark`, `felt-ink` | green baize | the same | the table, card backs, and words on them |
| `rail`, `chalk` | wood, yellow | the same | the table's edge, and pointing arrows |

## Table themes

Noir, Neon Casino, Cosy Pub and Space Station change the felt, card backs, corners, backdrop (`--table-cloth`) and the pitch of the sounds as well as the colours. A theme is each player's own choice and is saved on their device: the host cannot put somebody in colours they cannot read. Add one with a row in `src/lib/theme.ts` and a block in `src/index.css`; `tests/theme-contrast.test.ts` checks every theme.

The other themes in the menu keep the green table with their own palettes. Type, stamps, tags and motion are the same in all of them.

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

### Between phases

Every change of phase is the same: the old screen lifts away, a strip of felt (`PhaseBanner`) names what is next, and the new screen is dealt from below.

### Countdowns

Use `TimerRing` for every clock. It is calm until ten seconds. Then it turns red and beats once a second. A player who still has something to do also gets a sound and a buzz, once at ten and on each of the last five seconds, if their sound is on.

## Shifty, the mascot

A playing card in a hat, looking sideways at somebody. Every logo and icon is drawn from one shape in `scripts/rasterize-brand-assets.mjs`; run `npm run assets:brand` after changing it, and never edit the pictures by hand.

- The logo carries its own felt, so it works on every theme. Do not recolour it or put it on a second panel.
- Small sizes use thicker lines and no heart, so the face still reads at 16 pixels.
- `brand/` holds the two pictures that go into the Discord developer portal by hand: the app icon and the activity cover.

## Pieces

- `.stamp`: the result of a round.
- `.evidence-tag`: a clue somebody gave.
