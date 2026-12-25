import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { isDiscordActivity } from '@/lib/discord-context'
import { useIsOff } from '@/lib/flags'
import { replayUrl } from '@/lib/replay'
import type { ClientMessage, GameState } from '@/types/game'

type ReplayShareProps = {
  link: GameState['replayLink']
  sharerName: string
  /** Played in this round. */
  canShare: boolean
  /** Shared it, or runs the table. */
  canRemove: boolean
  send: (msg: ClientMessage) => void
}

/** Puts this round's replay behind a link. Everybody at the table can see that it is out there. */
export function ReplayShare({ link, sharerName, canShare, canRemove, send }: ReplayShareProps) {
  const { t, i18n } = useTranslation()
  const [note, setNote] = useState('')
  const off = useIsOff('replays')

  if (off) return null

  if (!link) {
    return canShare ? (
      <div className="flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
        <Button type="button" variant="outline" className="min-h-11" onClick={() => send({ type: 'SHARE_REPLAY' })}>
          {t('replay.share')}
        </Button>
        <p>{t('replay.shareHint')}</p>
      </div>
    ) : null
  }

  // Inside Discord the page lives on Discord's own address, which nobody else can open.
  const url = replayUrl(isDiscordActivity() ? 'https://imposter-game.site' : window.location.origin, link.id)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setNote(t('result.copied'))
    } catch {
      window.prompt(t('daily.copyPrompt'), url)
    }
  }
  const until = new Date(link.expiresAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })

  return (
    <div className="flex flex-col items-center gap-2 text-center text-sm text-foreground">
      <p>{t('replay.shared', { name: sharerName || t('replay.someone'), date: until })}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" className="min-h-11" onClick={() => void copy()}>
          {t('replay.copy')}
        </Button>
        {canRemove ? (
          <Button type="button" variant="outline" className="min-h-11" onClick={() => send({ type: 'UNSHARE_REPLAY' })}>
            {t('replay.remove')}
          </Button>
        ) : null}
      </div>
      <p role="status" className="empty:hidden">
        {note}
      </p>
    </div>
  )
}
