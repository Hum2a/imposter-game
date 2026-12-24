import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import type { ClientMessage } from '@/types/game'

/** The server counts two quiet minutes as away. */
const PING_MS = 30_000

/** A guest's ready button. While ready, using the page keeps them from counting as away. */
export function ReadyCheck({ ready, send }: { ready: boolean; send: (msg: ClientMessage) => void }) {
  const { t } = useTranslation()

  useEffect(() => {
    if (!ready) return
    let last = Date.now()
    const active = () => {
      if (Date.now() - last < PING_MS) return
      last = Date.now()
      send({ type: 'ACTIVE' })
    }
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const
    for (const e of events) window.addEventListener(e, active, { passive: true })
    return () => {
      for (const e of events) window.removeEventListener(e, active)
    }
  }, [ready, send])

  return (
    <div className="space-y-1">
      <Button
        type="button"
        variant={ready ? 'secondary' : 'default'}
        className="min-h-11 w-full sm:w-auto"
        aria-pressed={ready}
        onClick={() => send({ type: 'SET_READY', ready: !ready })}
      >
        {t(ready ? 'ready.on' : 'ready.off')}
      </Button>
      <p className="text-xs text-muted-foreground">{t(ready ? 'ready.onHint' : 'ready.offHint')}</p>
    </div>
  )
}
