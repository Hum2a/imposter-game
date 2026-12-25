import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ReportTable } from '@/components/ReportTable'
import { asLanguage } from '@/i18n/languages'
import { PUBLIC_QUERY, type TableLanguage } from '@/lib/public-tables'
import type { ClientMessage } from '@/types/game'

type PublicTableSwitchProps = {
  publicTable: { language: TableLanguage } | null
  isHost: boolean
  code: string
  send: (msg: ClientMessage) => void
  /** This host has been reported too often to open one. */
  blocked?: boolean
}

/** The host's switch for the public list. Everybody else is told when strangers can join. */
export function PublicTableSwitch({ publicTable, isHost, code, send, blocked }: PublicTableSwitchProps) {
  const { t, i18n } = useTranslation()
  const language: TableLanguage = asLanguage(i18n.language) ?? 'en'
  const asked = useRef(false)

  // Opened from "Open a public table": list it once, then forget the request.
  useEffect(() => {
    if (!isHost || asked.current) return
    const url = new URL(window.location.href)
    if (!url.searchParams.has(PUBLIC_QUERY)) return
    asked.current = true
    url.searchParams.delete(PUBLIC_QUERY)
    window.history.replaceState({}, '', url)
    send({ type: 'SET_PUBLIC_TABLE', on: true, language })
  }, [isHost, language, send])

  if (!isHost) {
    return publicTable ? (
      <div className="flex flex-col items-start gap-2 text-sm text-foreground">
        <p>{t('tables.listed')}</p>
        <ReportTable code={code} name={code} />
      </div>
    ) : null
  }
  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-primary"
          checked={publicTable !== null}
          onChange={(e) => send({ type: 'SET_PUBLIC_TABLE', on: e.target.checked, language })}
        />
        {t('tables.switch')}
      </label>
      <p>{t('tables.switchHint')}</p>
      {blocked ? (
        <p role="alert" className="text-foreground">
          {t('tables.blockedHost')}
        </p>
      ) : null}
    </div>
  )
}
