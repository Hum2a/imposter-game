import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatPairsForPaste, parseAllPastedPairs } from '@/lib/paste-word-pairs'
import { insertSavedWordList } from '@/lib/saved-word-lists'
import {
  fetchSharedPack,
  packLink,
  removeSharedPack,
  reportSharedPack,
  sharePack,
  showPackCode,
  takePackCodeFromUrl,
  type SharedPack,
} from '@/lib/shared-packs'

type SharedPacksPanelProps = {
  pasteText: string
  onPasteTextChange: (value: string) => void
  /** Set when the player has an account to save lists to. */
  onSaved?: () => void
}

export function SharedPacksPanel({ pasteText, onPasteTextChange, onSaved }: SharedPacksPanelProps) {
  const { t } = useTranslation()
  const [linked] = useState(takePackCodeFromUrl)
  const [code, setCode] = useState(linked ? showPackCode(linked) : '')
  const [name, setName] = useState('')
  const [pack, setPack] = useState<SharedPack | null>(null)
  const [shared, setShared] = useState<string | null>(null)
  const [busy, setBusy] = useState(linked !== null)
  const [message, setMessage] = useState<{ ok: boolean; key: string } | null>(null)

  const showPack = useCallback((reply: Awaited<ReturnType<typeof fetchSharedPack>>) => {
    setBusy(false)
    setPack(reply.ok ? reply.value : null)
    setMessage(reply.ok ? null : { ok: false, key: reply.error })
  }, [])

  useEffect(() => {
    if (!linked) return
    let gone = false
    void fetchSharedPack(linked).then((reply) => {
      if (!gone) showPack(reply)
    })
    return () => {
      gone = true
    }
  }, [linked, showPack])

  /** Runs one request at a time and shows how it went. */
  const run = async (work: () => Promise<{ ok: boolean; key: string }>) => {
    setBusy(true)
    setMessage(null)
    setMessage(await work())
    setBusy(false)
  }

  const share = () =>
    run(async () => {
      const reply = await sharePack(name, parseAllPastedPairs(pasteText))
      if (!reply.ok) return { ok: false, key: reply.error }
      setShared(reply.value)
      setName('')
      return { ok: true, key: 'shared' }
    })

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(packLink(value))
      setMessage({ ok: true, key: 'copied' })
    } catch {
      setMessage({ ok: false, key: 'copyFailed' })
    }
  }

  const act = (action: typeof reportSharedPack, done: string) =>
    run(async () => {
      const reply = await action(pack!.code)
      if (!reply.ok || !reply.value) return { ok: false, key: reply.ok ? 'notFound' : reply.error }
      setPack(null)
      if (done === 'removed') setShared(null)
      return { ok: true, key: done }
    })

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t('sharedPacks.title')}
      </p>
      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          setBusy(true)
          void fetchSharedPack(code).then(showPack)
        }}
      >
        <Label htmlFor="shared-pack-code">{t('sharedPacks.codeLabel')}</Label>
        <div className="flex gap-2">
          <Input
            id="shared-pack-code"
            className="min-h-11"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="BCDF-2345"
            autoComplete="off"
            maxLength={200}
          />
          <Button type="submit" variant="secondary" className="min-h-11" disabled={busy || !code.trim()}>
            {t('sharedPacks.preview')}
          </Button>
        </div>
      </form>

      {pack ? (
        <section aria-label={pack.name} className="space-y-2 rounded-lg border border-border bg-card p-3">
          <p className="font-medium break-words text-foreground">
            {pack.name} · {t('sharedPacks.count', { count: pack.pairs.length })}
          </p>
          <ul
            tabIndex={0}
            aria-label={t('sharedPacks.pairs')}
            className="max-h-40 overflow-y-auto rounded-md text-sm break-words text-muted-foreground"
          >
            {pack.pairs.map((p, i) => (
              <li key={i}>
                {p.crew} / {p.imposter}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="min-h-11"
              onClick={() => {
                onPasteTextChange(formatPairsForPaste(pack.pairs))
                setMessage({ ok: true, key: 'inBox' })
              }}
            >
              {t('sharedPacks.useInBox')}
            </Button>
            {onSaved ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const saved = await insertSavedWordList(pack.name, pack.pairs)
                    if (saved.ok) onSaved()
                    return { ok: saved.ok, key: saved.ok ? 'saved' : 'saveFailed' }
                  })
                }
              >
                {t('sharedPacks.save')}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="min-h-11 text-destructive hover:text-destructive"
              disabled={busy}
              onClick={() =>
                pack.mine ? act(removeSharedPack, 'removed') : act(reportSharedPack, 'reported')
              }
            >
              {t(pack.mine ? 'sharedPacks.remove' : 'sharedPacks.report')}
            </Button>
          </div>
        </section>
      ) : null}

      <div className="space-y-1.5 border-t border-border pt-3">
        <Label htmlFor="shared-pack-name">{t('sharedPacks.shareLabel')}</Label>
        <div className="flex gap-2">
          <Input
            id="shared-pack-name"
            className="min-h-11"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('sharedPacks.namePlaceholder')}
            maxLength={60}
            autoComplete="off"
          />
          <Button type="button" variant="secondary" className="min-h-11" disabled={busy} onClick={share}>
            {t('sharedPacks.share')}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t('sharedPacks.shareHelp')}</p>
        {shared ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-lg font-semibold text-foreground">{showPackCode(shared)}</span>
            <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => copy(shared)}>
              {t('sharedPacks.copyLink')}
            </Button>
          </div>
        ) : null}
      </div>

      <p
        role="status"
        className={message?.ok ? 'text-sm text-emerald-700 dark:text-emerald-400' : 'text-sm text-destructive'}
      >
        {message ? t(`sharedPacks.${message.key}`) : ''}
      </p>
    </div>
  )
}
