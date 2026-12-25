import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { takeUpdate, useUpdateReady } from '@/lib/offline'

/** A newer version is ready. It waits for the player, and never shows during a round. */
export function UpdateToast() {
  const { t } = useTranslation()
  const ready = useUpdateReady()
  const [closed, setClosed] = useState(false)
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4">
      {ready && !closed ? (
        <div className="pointer-events-auto flex w-full max-w-md flex-col gap-3 rounded-xl border-2 border-primary bg-card p-4 shadow-[0_6px_0_var(--card-edge)]">
          <p className="font-display text-lg text-foreground">{t('update.title')}</p>
          <p className="text-sm text-muted-foreground">{t('update.body')}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="min-h-11" onClick={takeUpdate}>
              {t('update.now')}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setClosed(true)}>
              {t('update.later')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
