import { X } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BadgeChip } from '@/components/RecordCard'
import { Button } from '@/components/ui/button'
import type { BadgeId } from '@/lib/player-record'
import { cue } from '@/sfx/engine'
import { useStill } from '@/lib/comfort'

/** New badges, at the foot of the screen until closed or the round moves on. */
export function BadgeToast({ badges }: { badges: readonly BadgeId[] }) {
  const { t } = useTranslation()
  const still = useStill()
  const [closed, setClosed] = useState(false)
  const show = badges.length > 0 && !closed

  useEffect(() => {
    if (show) cue('join')
  }, [show])

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4">
      {show ? (
        <motion.div
          initial={still ? false : { y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 380, damping: 24 }}
          className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border-2 border-primary bg-card p-4 shadow-[0_6px_0_var(--card-edge)]"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <p className="font-display text-lg text-foreground">{t('badges.new', { count: badges.length })}</p>
            <ul className="flex max-h-60 flex-col gap-3 overflow-y-auto">
              {badges.map((id) => (
                <li key={id} className="flex items-center gap-3">
                  <BadgeChip id={id} earned />
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-foreground">{t(`badges.${id}`)}</p>
                    <p className="text-muted-foreground">{t(`badges.${id}_how`)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" aria-label={t('badges.close')} onClick={() => setClosed(true)}>
            <X className="size-4" aria-hidden />
          </Button>
        </motion.div>
      ) : null}
    </div>
  )
}
