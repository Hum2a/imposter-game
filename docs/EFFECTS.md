# Effects

An effect stays when it tells a player something or marks a moment. Otherwise it goes: it costs frames and competes with the thing the player should look at.

## Which effect in which phase

One signature effect on each screen. It is the thing people remember, so nothing else on that screen competes with it. Sparks on a press and the lamp light do not count: they are everywhere and very quiet.

| Screen | Signature | Why there |
| --- | --- | --- |
| Front page | `SuspectTable`, a round in four seconds | It shows the game faster than words do. |
| Invite | `DecryptedText` on the code | You are being let in on a secret. |
| Lobby | Living faces: sway, blink, hop when ready | Waiting should feel like company. |
| Writing a clue | The card you hold up to peek | The secret is the whole point of this screen. |
| Clues on the table | Cards turn over and the clue is typed | Everybody reads one clue at a time. |
| Talking | None | People should look at each other. |
| Voting | The stamp on a poster | Your vote has weight. |
| Defence, final guess | None | One person has the word. |
| Result | The unmasking, then confetti or a cracked card | The one moment that may be big. |

What each one weighs, compressed, without the parts every page already has. All are in the page only where used.

| Effect | KB |
| --- | --- |
| `StarBorder` | 5.3 |
| `DecryptedText` | 4.3 |
| `FuzzyText` | 4.1 |
| `ClickSpark` | 3.9 |
| `SpotlightCard` | 3.4 |
| `Magnet` | 2.5 |
| Confetti and the cracked card | 0.7 |
| `BorderBeam` | 0.6 |

Measured on 25 December 2026 with esbuild, minified and gzipped.

## Words

Only these move: a room code (`DecryptedText`), a clue (`typed`), a verdict (`stamp`) and the name of the next phase (`PhaseBanner`). Never running text or a headline somebody needs to read. None of them cuts a word into letters in the page, so every language works, and screen readers get the plain word at once.

## Mouse only

`Magnet`, `SpotlightCard` and `ClickSpark` do nothing under a finger, where nobody would see them. A press with the keyboard still gets a spark. They work the same inside Discord, and stop at Calm.

## The light behind the table

`GameAtmosphere` is two still gradients in the theme's own colours. It redraws nothing, so there is nothing to pause in a hidden tab and nothing to turn down on a slow phone. Everything that does move stops by itself when the tab is hidden, and goes to Calm on a device that cannot keep up ([below](#slow-phones)).

## Kept

| Effect | Where | What it is for |
| --- | --- | --- |
| `StarBorder` | The one main button on a screen | "Press this." One per screen. Uses the theme's colours. |
| `ClickSpark` | Everywhere, through `GameAtmosphere` | A small answer to every click. Draws nothing when idle. |
| `SpotlightCard` | Landing steps, invite card | Follows the pointer, like a torch. |
| `Magnet` | Lobby logo, landing button | A little pull on the mascot and the main button. |
| `DecryptedText` | Room code on the invite page | The code cracks open once. |
| `FuzzyText` | 404 | The page is broken, and looks it. |
| `BorderBeam` | Invite card, the winner's card | A moment that deserves it. |
| `InviteHandoff` | About | An invitation opens into a seat. See [PLAYGROUND.md](./PLAYGROUND.md). |
| Card flips, stamps, confetti, `PhaseBanner`, `TimerRing` | The round | Part of the game. See [ART_DIRECTION.md](./ART_DIRECTION.md). |

## Removed

| Effect | Where it was | Why |
| --- | --- | --- |
| `Aurora`, `Particles` | Behind every screen, the game included | Two WebGL canvases redrawing all the time, for a muddy tint. The lamp light in `GameAtmosphere` is CSS and costs nothing. |
| `SplashCursor` | Landing | Rainbow smoke over the table, and it painted over the QR code. |
| `BlurText` | Landing headline | The headline was unreadable for the first two seconds. |
| `CountUp` | Landing | Counted to three. |
| `TextPressure` | How to play | Loaded a different font and lost the spaces: "HOWTOPLAY". |
| `PixelCard` | How to play | A large black box with text nobody could read. |
| `GlareHover` | How to play | Put each rule's number on a line of its own. |
| `SplitText`, `FadeContent` | About | The only users of GSAP, on three paragraphs. |
| `LetterGlitch` | 404 | Too faint to see, and always running. |
| `BounceCards`, `GradientText`, `GridMotion`, `ShinyText`, `TiltedCard`, `TrueFocus`, `MagicCard`, `NumberTicker` | Nowhere | Never used. |

Bring one back with `npx shadcn@latest add @react-bits/<Name>-TS-TW`, and say here what it is for.

## Measured, 25 December 2026

Production build in headless Chromium at 1000 by 800, processor slowed four times, no graphics card. A real phone or laptop does better in both columns; compare the two, not the numbers alone.

| Page | Frames a second | JavaScript loaded |
| --- | --- | --- |
| `/` | 16 → 60 | 2120 KB → 656 KB |
| `/how-to-play` | 18 → 60 | 2120 KB → 659 KB |
| `/about` | 20 → 60 | 2129 KB → 1226 KB |
| `/play/CODE` | 19 → 60 | 2120 KB → 787 KB |
| 404 | 60 → 60 | 2120 KB → 656 KB |

Sizes are before compression. Most of that drop is each page now loading on its own (`src/Root.tsx`), and the rest is the removed effects and GSAP.

## Slow phones

A device with little memory (2 GB, or 4 GB with four cores or fewer), or with data saving on, starts at Calm: cards still turn, but no sparks, confetti, glows or magnets. Any other device moves to Calm if it drops under 40 frames a second twice in a row during a game (`src/lib/device.ts`). The Comfort menu says when that happened, and choosing Full there always wins. Safari and Firefox do not report memory, so on those only the frame check applies.

What each page downloads, for the same reason:

- The accounts library (Supabase) comes with the game and the daily puzzle, not the front page.
- Discord's kit comes only inside Discord.

Measured on 25 December 2026: production build, headless Chromium, 393 by 851, processor slowed four times. Not a real phone.

| | Before | After |
| --- | --- | --- |
| JavaScript, front page | 690 KB | 468 KB |
| JavaScript, straight into a game | 1340 KB | 1196 KB |
| Frames a second, lobby to result | 59 to 60 | 59 to 60 |
| Slowest key press or tap | 32 ms | 32 ms (24 ms at Calm) |
