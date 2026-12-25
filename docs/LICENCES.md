# Licences

The game's own code is [MIT](../LICENSE). Some pieces are other people's, and keep their own terms. Players can read all of them at `/licences.txt`, linked from the About page. The build writes that file from what is really in it.

## Copied into this repository

| From | Files | Licence |
|---|---|---|
| [React Bits](https://reactbits.dev) | `StarBorder`, `ClickSpark`, `SpotlightCard`, `Magnet`, `DecryptedText`, `FuzzyText` in `src/components/` | [MIT + Commons Clause](../licences/react-bits.txt) |
| [Magic UI](https://magicui.design) | `border-beam` in `src/components/ui/` | [MIT](../licences/magic-ui.txt) |
| [shadcn/ui](https://ui.shadcn.com) | `alert-dialog`, `alert`, `badge`, `button`, `card`, `input`, `label`, `separator`, `skeleton`, `switch` in `src/components/ui/` | [MIT](../licences/shadcn-ui.txt) |

**React Bits is not plain MIT.** Using it in the game is fine, also if the game ever earns money. Selling or handing out the components themselves is not, changed or not. So never put these six into a component library, a template or an npm package.

## Installed

| What | Licence |
|---|---|
| Alfa Slab One, Public Sans, Courier Prime, OpenDyslexic | SIL Open Font License 1.1. Free to use and ship, not to sell on their own |
| `@hum2a/playground` | MIT, Humza's own ([PLAYGROUND.md](./PLAYGROUND.md)) |
| Everything else that reaches players | MIT, ISC, Apache 2.0, 0BSD or Unlicense |

`tests/licences.test.ts` fails when a package with another kind of licence comes in, or a copied component is missing here.

## Made for the game

Shifty, the logo, the icons and the suspects are drawn for the game. The music and sounds are made by code while you play (`src/lib/synth.ts`), so there are no recordings. The word lists are written by hand.
