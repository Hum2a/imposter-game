import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Lightbulb } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { HINT_PHASES, hintIsNew, markHintsSeen } from '@/lib/phase-hints'
import type { Phase } from '@/types/game'

/** One tip the first time this browser reaches a phase, and never again. */
export function PhaseHint({ phase }: { phase: Phase }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(() => hintIsNew(phase))

  useEffect(() => {
    if (open) markHintsSeen([phase])
  }, [open, phase])

  if (!open) return null
  return (
    <aside
      aria-label={t('hint.label')}
      className="mx-auto mt-4 flex w-[calc(100%-2rem)] max-w-2xl flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-primary/30 bg-card px-4 py-3 text-sm text-foreground"
    >
      <Lightbulb className="size-4 shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1 basis-56">{t(`hint.${phase}`)}</p>
      <div className="flex gap-2">
        <Button type="button" size="sm" className="min-h-11" onClick={() => setOpen(false)}>
          {t('hint.ok')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="min-h-11"
          onClick={() => {
            markHintsSeen(HINT_PHASES)
            setOpen(false)
          }}
        >
          {t('hint.off')}
        </Button>
      </div>
    </aside>
  )
}
