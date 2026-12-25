/** How things move, for motion/react. The same lengths as the --motion-* tokens in src/index.css. See docs/ART_DIRECTION.md. */
export const SECONDS = { quick: 0.15, card: 0.3, beat: 0.45 } as const

export const SPRING = {
  /** A card turning over. */
  flip: { type: 'spring', stiffness: 420, damping: 26 },
  /** Something small arriving: a seat, a toast, an award. */
  pop: { type: 'spring', stiffness: 380, damping: 24 },
} as const

/** Seconds between neighbours in a list. */
export const STAGGER = 0.15

/** The name that lets a player's face travel from its place on one screen to its place on the next. One per screen. */
export const faceName = (playerId: string) => `face-${playerId.replace(/[^\w-]/g, '_')}`
