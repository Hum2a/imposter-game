import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { EMOJI, useReactions } from '@/lib/reactions'
import { useStill } from '@/lib/comfort'
import { SPRING } from '@/lib/motion'

/** Whatever this player just threw out, over the corner of their card. The tray reads it out. */
export function ReactionBubble({ playerId }: { playerId: string }) {
  const { t } = useTranslation()
  const still = useStill()
  const now = useReactions().find((s) => s.playerId === playerId)
  const emoji = now && now.reaction in EMOJI ? EMOJI[now.reaction as keyof typeof EMOJI] : null
  return (
    <span aria-hidden className="pointer-events-none absolute -top-4 left-2 z-lifted">
      <AnimatePresence>
        {now ? (
          <motion.span
            key={now.key}
            data-reaction={now.reaction}
            initial={still ? false : { opacity: 0, y: 14, scale: 0.5, rotate: -8 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
            exit={still ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -18 }}
            transition={SPRING.pop}
            className={
              emoji
                ? 'absolute left-0 top-0 text-4xl leading-none drop-shadow-md'
                : 'absolute left-0 top-0 whitespace-nowrap rounded-full border-2 border-foreground bg-card px-3 py-1 font-display text-sm text-foreground shadow-md'
            }
          >
            {emoji ?? t(`reactions.${now.reaction}`)}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  )
}
