import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '@/components/ConfirmModal'
import { Button } from '@/components/ui/button'
import { deleteMyData, myData } from '@/lib/my-data'
import { getSupabase } from '@/lib/supabase-client'

/** Take your data with you, or have it all deleted. Works for guests too: theirs is only in the browser. */
export default function YourData({ online }: { online: boolean }) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const account = async () => (online ? getSupabase() : null)

  const run = async (what: () => Promise<void>) => {
    setBusy(true)
    setFailed(false)
    try {
      await what()
    } catch {
      setFailed(true)
    }
    setBusy(false)
  }
  const download = () =>
    run(async () => {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([await myData(await account())], { type: 'application/json' }))
      link.download = 'imposter-my-data.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    })
  const forget = () =>
    run(async () => {
      await deleteMyData(await account())
      window.location.assign('/')
    })

  return (
    <section aria-labelledby="your-data" className="flex flex-col items-start gap-3 rounded-lg border border-border p-4">
      <h2 id="your-data" className="!m-0 text-base font-semibold">{t('data.title')}</h2>
      <p className="text-sm text-muted-foreground">
        {t(online ? 'data.online' : 'data.guest')}{' '}
        <a href="/privacy" className="text-primary underline underline-offset-4">{t('data.more')}</a>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="min-h-11" busy={busy} onClick={() => void download()}>
          {t('data.download')}
        </Button>
        <Button type="button" variant="outline" className="min-h-11 text-destructive" disabled={busy} onClick={() => setAsking(true)}>
          {t(online ? 'data.deleteAccount' : 'data.deleteBrowser')}
        </Button>
      </div>
      {failed ? <p role="alert" className="text-sm text-destructive">{t('data.failed')}</p> : null}
      <ConfirmModal
        open={asking}
        onOpenChange={setAsking}
        title={t('data.sure')}
        description={t(online ? 'data.sureOnline' : 'data.sureGuest')}
        confirmLabel={t('data.yes')}
        cancelLabel={t('data.no')}
        variant="destructive"
        onConfirm={() => void forget()}
      />
    </section>
  )
}
