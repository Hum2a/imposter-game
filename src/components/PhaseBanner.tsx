import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { Phase } from '@/types/game'

/** A strip of felt that names the next part of the round as the screens change over. Decorative, and never in the way. */
export function PhaseBanner({ phase }: { phase: Phase }) {
  const { t } = useTranslation()
  const [first] = useState(phase)
  const [moved, setMoved] = useState(false)
  if (phase !== first && !moved) setMoved(true)
  if (!moved) return null
  return (
    <div aria-hidden key={phase} className="phase-banner">
      <span className="font-display text-4xl text-felt-ink sm:text-6xl">{t(`phaseBanner.${phase}`)}</span>
    </div>
  )
}
