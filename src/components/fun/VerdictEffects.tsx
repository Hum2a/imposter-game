import { motion } from 'motion/react'
import type { CSSProperties } from 'react'

const COLOURS = ['var(--tag)', 'var(--stamp)', 'var(--primary)', 'oklch(0.72 0.14 230)']

/** A single burst. Callers leave it out under reduced motion. */
export function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 48 }, (_, i) => (
        <span
          key={i}
          className="confetti"
          style={
            {
              left: `${(i * 37) % 100}%`,
              background: COLOURS[i % COLOURS.length],
              '--drift': `${((i * 53) % 120) - 60}px`,
              '--spin': `${360 + ((i * 97) % 540)}deg`,
              animationDelay: `${(i % 12) * 60}ms`,
              animationDuration: `${1800 + ((i * 71) % 1200)}ms`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}

const CRACKS = [
  'M50 18L38 30L41 44L24 58L20 78L6 100',
  'M50 18L62 28L58 42L76 55L74 76L92 100',
  'M50 18L30 14L18 22L0 16',
  'M50 18L70 10L84 18L100 8',
  'M41 44L55 52L52 70L60 100',
  'M24 58L10 52L0 60',
  'M76 55L90 48L100 54',
]

/** The card cracks from the verdict outwards. */
export function Shatter() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 size-full"
    >
      {CRACKS.map((d, i) => (
        <motion.path
          key={d}
          d={d}
          vectorEffect="non-scaling-stroke"
          className="fill-none stroke-foreground/20 stroke-[1.5]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.08, delay: i * 0.04, ease: 'easeOut' }}
        />
      ))}
    </svg>
  )
}
