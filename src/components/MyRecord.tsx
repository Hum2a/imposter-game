import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { RecordCard, RecordSkeleton } from '@/components/RecordCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { localRounds } from '@/lib/local-record'
import { cloudRounds, mySharedProfile, profileUrl, setProfileShared } from '@/lib/profile-share'
import type { RoundFact } from '@/lib/player-record'

type MyRecordProps = {
  /** Rounds are kept with an account, not only in this browser. */
  online: boolean
  /** The account can be shared: signed in by email or Discord. */
  canShare: boolean
  avatar: string
}

/** The player's own record, with a share switch that starts off. */
export function MyRecord({ online, canShare, avatar }: MyRecordProps) {
  const { t } = useTranslation()
  const [rounds, setRounds] = useState<readonly RoundFact[] | null>(() => (online ? null : localRounds()))
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!online) return
    let gone = false
    void cloudRounds().then((found) => {
      if (gone) return
      setFailed(found === null)
      // Better this browser's rounds than none.
      setRounds(found ?? localRounds())
    })
    return () => {
      gone = true
    }
  }, [online])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('record.title')}</CardTitle>
        <CardDescription>{t(online && !failed ? 'record.descOnline' : 'record.descLocal')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {rounds === null ? (
          <>
            <p role="status" className="sr-only">{t('record.loading')}</p>
            <RecordSkeleton />
          </>
        ) : (
          <RecordCard rounds={rounds} />
        )}
        {canShare ? <ShareSwitch avatar={avatar} /> : null}
      </CardContent>
    </Card>
  )
}

function ShareSwitch({ avatar }: { avatar: string }) {
  const { t } = useTranslation()
  const id = useId()
  /** Undefined until we know. */
  const [share, setShare] = useState<string | null | undefined>(undefined)
  const [note, setNote] = useState('')

  useEffect(() => {
    let gone = false
    mySharedProfile(avatar).then(
      (found) => {
        if (!gone) setShare(found)
      },
      () => {
        if (!gone) setNote(t('record.shareFailed'))
      }
    )
    return () => {
      gone = true
    }
  }, [avatar, t])

  const change = async (on: boolean) => {
    setNote('')
    try {
      setShare(await setProfileShared(on, avatar))
    } catch {
      setNote(t('record.shareFailed'))
    }
  }

  const copy = async () => {
    if (!share) return
    try {
      await navigator.clipboard.writeText(profileUrl(share))
      setNote(t('record.copied'))
    } catch {
      window.prompt(t('daily.copyPrompt'), profileUrl(share))
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor={id} className="flex flex-col gap-1 text-sm">
          {t('record.share')}
          <span className="font-normal text-muted-foreground">{t(share ? 'record.shareOn' : 'record.shareOff')}</span>
        </Label>
        <Switch id={id} checked={!!share} disabled={share === undefined} onCheckedChange={(on) => void change(on)} />
      </div>
      {share ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void copy()}>
            {t('record.copy')}
          </Button>
          <Button asChild variant="ghost" className="min-h-11">
            <a href={profileUrl(share)} target="_blank" rel="noreferrer">
              {t('record.open')}
            </a>
          </Button>
        </div>
      ) : null}
      <p role="status" className="text-sm text-foreground empty:hidden">
        {note}
      </p>
    </div>
  )
}
