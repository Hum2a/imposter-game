import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

/** Discord tables are joined from Discord, so this opens Discord's own invite window. */
export function DiscordInvite({ onInvite }: { onInvite: () => Promise<unknown> }) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  return (
    <div className="space-y-1">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="min-h-11"
        onClick={() => {
          setFailed(false)
          onInvite().catch(() => setFailed(true))
        }}
      >
        {t('invite.discord')}
      </Button>
      <p role="status" className="text-sm text-destructive">
        {failed ? t('invite.discordFailed') : ''}
      </p>
    </div>
  )
}
