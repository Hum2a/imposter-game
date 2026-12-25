import { Mail, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SuspectAvatar } from '@/components/SuspectAvatar'
import { Button } from '@/components/ui/button'
import { parseSuspect } from '@/lib/suspect-avatar'
import { cn } from '@/lib/utils'

const FACES = ['s:01131', 's:52212', 's:35563', 's:23354'] as const

/** An invitation that opens into a seat at the table. After "Party Join Handoff" in Humza's playground (docs/PLAYGROUND.md). */
export function InviteHandoff({ className }: { className?: string }) {
  const { t } = useTranslation()
  const [seated, setSeated] = useState(false)
  const card = 'col-start-1 row-start-1 flex flex-col items-center justify-center gap-4 rounded-xl border-2 p-6 text-center motion-safe:transition-[opacity,scale,translate,visibility] motion-safe:duration-(--motion-card) motion-safe:ease-deal'
  return (
    // Both sides share one place, so nothing jumps.
    <div className={cn('grid w-full max-w-md', className)}>
      <section inert={seated} className={cn(card, 'border-border bg-card shadow-dealt', seated && 'invisible -translate-y-3 scale-90 opacity-0')}>
        <Mail aria-hidden className="size-8 text-primary" />
        <p className="font-display text-xl text-foreground">{t('handoff.invite')}</p>
        <Button type="button" className="min-h-11" onClick={() => setSeated(true)}>
          {t('handoff.sit')}
        </Button>
      </section>
      <section inert={!seated} className={cn(card, 'border-rail bg-felt text-felt-ink', !seated && 'invisible translate-y-4 scale-95 opacity-0')}>
        <ul aria-hidden className="flex gap-3">
          {FACES.map((face, i) => (
            <li
              key={face}
              className={cn('lively motion-safe:transition-[scale] motion-safe:duration-(--motion-card) motion-safe:ease-deal', !seated && 'scale-0')}
              style={{ transitionDelay: seated ? `${150 + i * 90}ms` : undefined }}
            >
              <SuspectAvatar suspect={parseSuspect(face)!} size={52} />
            </li>
          ))}
        </ul>
        <p role="status" className="font-display text-xl">{seated ? t('handoff.seated') : ''}</p>
        <Button type="button" variant="secondary" className="min-h-11" onClick={() => setSeated(false)}>
          <RotateCcw aria-hidden />
          {t('handoff.again')}
        </Button>
      </section>
    </div>
  )
}
