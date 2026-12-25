# Agent notes

Imposter is a party game. The UI should feel loud, playful, and a bit suspicious. It should not look like a SaaS dashboard.

## UI libraries (required)

When you add or restyle a screen, use the interesting components that are already in the repo before inventing a plain card:

- **The playground** (playground.humza.website) — Humza’s archive of small HTML pieces, a place for ideas. We do not install the package or show its frames: a frame cannot follow the theme, the language, the comfort settings or a screen reader. Remake the idea as one of our own components, as `InviteHandoff` does, and name the piece it came from. See [docs/PLAYGROUND.md](docs/PLAYGROUND.md). React Bits, Magic UI, and Motion are the React components for the real screens.
- **React Bits** (files in `src/components/`: `StarBorder`, `ClickSpark`, `SpotlightCard`, `Magnet`, `DecryptedText`, `FuzzyText`). [docs/EFFECTS.md](docs/EFFECTS.md) says what each one is for and which were tried and removed. Add more with `npx shadcn@latest add @react-bits/<Name>-TS-TW`, and list it in [docs/LICENCES.md](docs/LICENCES.md). Never move these into a library or package: their licence forbids it.
- **Magic UI** (`src/components/ui/border-beam.tsx`) and **Motion** (`motion/react`).
- **shadcn/ui** stays the right tool for inputs, labels, switches, dialogs, and alerts. Do not replace a working form control with a decorative canvas.

Go broad. A new screen should show several of these, not one token badge on an otherwise flat layout.

## Tone and playability

- Copy is a host at a table, not a help center.
- Keep the Discord Activity iframe responsive. No full-screen canvas behind the table: `GameAtmosphere` is plain CSS on purpose.
- Respect `prefers-reduced-motion`. The React Bits components do this themselves; do not bypass it.
- Decorative canvases are `aria-hidden` or have an accessible name. Real actions stay real buttons and links with visible focus.
