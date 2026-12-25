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

| `good`, `warn` | green, brown | light green, amber | "it worked" and "take care", as words |
| `felt`, `felt-dark`, `felt-ink` | green baize | the same | the table, card backs, and words on them |
| `rail`, `chalk` | wood, yellow | the same | the table's edge, and pointing arrows |

Red means guilt. Do not use `stamp` for decoration, and use `destructive` for buttons that delete or remove.

Lint refuses hex colours, Tailwind's own palette (`red-500`) and numbered layers (`z-50`) in components. Drawings and copied components are let off, in `eslint.config.js`.

Two **high-contrast** themes have at least 7 to 1 for every word. "System" follows the device: light or dark, and high contrast when it asks for more. In Discord that is what Discord's window reports. Its kit has no theme to read. The theme is set before the first paint, so none flashes by.

## Table themes

Noir, Neon Casino, Cosy Pub and Space Station change the felt, card backs, corners, backdrop (`--table-cloth`) and the pitch of the sounds as well as the colours. A theme is each player's own choice and is saved on their device: the host cannot put somebody in colours they cannot read. Add one with a row in `src/lib/theme.ts` and a block in `src/index.css`; `tests/theme-contrast.test.ts` checks every theme.

The other themes in the menu keep the green table with their own palettes. Type, stamps, tags and motion are the same in all of them.

## Type

| Role | Font | Class |
| --- | --- | --- |
| Display | Alfa Slab One | `h1`, `h2`, `CardTitle`, or `font-display` |
| Evidence | Courier Prime | `font-mono`: room codes, clues, stamps |
| Everything else | Public Sans | default |

The fonts come from our own server through `@fontsource`, so no outside font host is needed. That matters inside Discord, which blocks them. All are under the SIL Open Font License. Never set body text in the first two.

Alfa Slab One has a single weight, so do not add `font-bold` to it.

Letters are 16 pixels on a phone, 18 on a computer and grow with the window from there, up to 28 on a big television. `h1` and `h2` have their own sliding sizes (`--step-title`, `--step-heading`). Sizes in `rem` follow along; sizes in pixels do not.

Numbers that change get `tabular-nums`, so they do not jiggle.

The two fonts on every screen are fetched first. Until they arrive a stand-in of the same width and height is shown, so nothing moves.

## Icons

- Lucide, and our own in `src/components/icons.tsx`: imposter, clue, vote, suspicion. Same grid, 2 wide lines, one colour.
- `size-4` beside words, `size-5` or `size-6` alone. Leave the line width.
- Every icon is `aria-hidden`: the words say it, or the button has a label.
- Emoji only for what people feel or share: reactions, pair ratings, emoji faces, medals and copied results. Not for buttons or rules, because every device draws them differently.
- Import icons one by one. They count towards the script limit in [SPEED.md](./SPEED.md).

## Four kinds of screen

| Screen | Size in the tests | Rule |
| --- | --- | --- |
| Phone | 390 by 844 | One column. The table becomes a list. |
| Discord's panel | 820 by 480 | Low: the main action must not need scrolling far. |
| Computer | 1280 by 800 | Seats around the table. |
| Television | 1920 by 1080 | The same, bigger. |

Use `sm:` and `lg:` for the page, and `@container` for a piece that can be narrow on a wide page, such as `SeatedTable`. `e2e/surfaces.spec.ts` checks that nothing sticks out and that a finger can hit everything.

## States

Every piece has: normal, hover, focus (a thick ring in `ring`), off, and where it fits busy (`<Button busy>`), loading, empty and failed.

- **Loading:** `Skeleton` in the size of the real thing, and hidden words for screen readers.
- **Empty:** say so, and what to do next.
- **Failed:** `LoadFailed`, with a retry. Never show "empty" when it failed.

`npm run gallery` shows all of them on one page. It is not part of the game. A new component must be added to `gallery/pieces.tsx`.

## Spacing and shape

- Steps of 4px. `gap-2` inside a control, `gap-4` between things in a card, `gap-6` between cards.
- Lay out with `flex flex-col gap-*`. The base styles for headings and paragraphs override `space-y-*`.
- Cards have a solid bottom edge (`--card-edge`) so they look like objects.
- Shadows: `shadow-dealt` for cards, `shadow-piece` for smaller things.
- Layers: `z-raised`, `z-lifted`, `z-bar`, `z-dialog`, `z-cover`.
- With a finger, buttons, boxes and menus are at least 44 pixels, from `src/index.css`.

## Motion

| Token | Length | Use |
| --- | --- | --- |
| `--motion-quick` | 150ms | hover, press, toggles |
| `--motion-card` | 300ms | a card or screen arriving |
| `--motion-beat` | 450ms | a verdict landing (`animate-stamp`) |

`ease-deal` overshoots a little, like a card sliding across felt. One big movement at a time. Put `motion-safe:` on every animation; with reduced motion the final state shows at once.

For `motion/react`, take the lengths and springs from `src/lib/motion.ts`: `SPRING.flip` for a card turning, `SPRING.pop` for something small arriving. Do not write numbers in a screen. `tests/motion.test.ts` checks that, and that these lengths equal the ones above.

Every movement is in the gallery (`npm run gallery`, at the bottom) with what is left of it at Calm. Shakes, sways and anything that crosses the screen run only at Full.

### Between phases

Every change of phase is the same: the old screen lifts away, a strip of felt (`PhaseBanner`) names what is next, and the new screen is dealt from below. Faces do not leave. Each one travels from its place on the old screen to its place on the new one, so everybody can follow who is who.

- Give a face `glide` on `Avatar` for that. **Only one per player on a screen**: with two, the browser cancels the whole change and the screens just swap. `e2e/game-flow.spec.ts` checks it.
- The new screen takes presses and typing from the start.
- At Calm the screens fade and faces stay put. A browser without view transitions fades too.

### Things on top

Drawers slide in from the side, dialogs grow in the middle, messages rise from the foot of the screen. All leave faster than they came, and never catch a press while leaving. Messages go through `Toast`: they stack, the newest lowest, and none covers another.

### Countdowns

Use `TimerRing` for every clock. It is calm until ten seconds. Then it turns red and beats once a second. A player who still has something to do also gets a sound and a buzz, once at ten and on each of the last five seconds, if their sound is on.

## Shifty, the mascot

A playing card in a hat, looking sideways at somebody. Every logo and icon is drawn from one shape in `scripts/rasterize-brand-assets.mjs`; run `npm run assets:brand` after changing it, and never edit the pictures by hand. CI draws them again (`npm run assets:check`) and fails if one differs.

- The logo carries its own felt, so it works on every theme. Do not recolour it or put it on a second panel.
- Small sizes use thicker lines and no heart, so the face still reads at 16 pixels.
- `brand/` holds the two pictures that go into the Discord developer portal by hand: the app icon and the activity cover.

## Pieces

- `.stamp`: the result of a round.
- `.evidence-tag`: a clue somebody gave.
