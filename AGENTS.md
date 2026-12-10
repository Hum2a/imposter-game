# Agent notes

Imposter is a party game. The UI should feel loud, playful, and a bit suspicious. It should not look like a SaaS dashboard.

## UI libraries (required)

When you add or restyle a screen, use the interesting components that are already in the repo before inventing a plain card:

- **`@hum2a/playground`** — Humza’s specimen archive (`0.1.0` on npm). It is a normal dependency, and it is not a React component library. The package README and `llms.txt` say it exports catalogue data and iframe attributes (`getSpecimen`, `resolvePayload`, `getSpecimenFrameProps`, `specimens`), ships no React runtime, and must be shown in a sandboxed iframe (`sandbox="allow-scripts"` only). Do not paste specimen HTML, CSS, or scripts into the host page. Embed a relevant specimen with `PlaygroundFrame` and pass `forceReducedMotion` when the user prefers reduced motion. React Bits, Magic UI, and Motion are the React components for the real screens.
- **React Bits** (files in `src/components/` such as `Aurora`, `BlurText`, `SplitText`, `GradientText`, `ShinyText`, `StarBorder`, `ClickSpark`, `DecryptedText`, `SpotlightCard`, `GlareHover`, `PixelCard`, `Particles`, `SplashCursor`, `FuzzyText`, `LetterGlitch`, `TrueFocus`, `TextPressure`, `CountUp`, `FadeContent`, `Magnet`). Add more with `npx shadcn@latest add @react-bits/<Name>-TS-TW`.
- **Magic UI** (`src/components/ui/magic-card.tsx`, `border-beam.tsx`, `number-ticker.tsx`) and **Motion** (`motion/react`).
- **shadcn/ui** stays the right tool for inputs, labels, switches, dialogs, and alerts. Do not replace a working form control with a decorative canvas.

Go broad. A new screen should show several of these, not one token badge on an otherwise flat layout.

## Tone and playability

- Copy is a host at a table, not a help center.
- Keep the Discord Activity iframe responsive. Do not mount `SplashCursor` inside the game shell or the Activity. `GameAtmosphere` already keeps the fluid cursor off the table.
- Respect `prefers-reduced-motion`. The React Bits components do this themselves; do not bypass it. Playground iframes must get `forceReducedMotion`.
- Decorative canvases are `aria-hidden` or have an accessible name. Real actions stay real buttons and links with visible focus.
