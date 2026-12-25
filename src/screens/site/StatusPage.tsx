import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { GameAtmosphere } from '@/components/fun/GameAtmosphere'
import { fetchStatus, type ServerStatus } from '@/lib/flags'
import { PROTOCOL } from '@/lib/protocol'

declare const __RELEASE__: string

/** `/status`: is the game server there, which versions are these, and what is switched off. */
export function StatusPage() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<ServerStatus | null | 'asking'>('asking')

  useEffect(() => {
    document.title = `${t('status.title')} · Imposter`
  }, [t])
  useEffect(() => {
    void fetchStatus().then(setStatus)
  }, [])

  const found = status === 'asking' ? null : status
  const rows: [string, string][] = [
    [t('status.page'), `${__RELEASE__} · ${PROTOCOL}`],
    [t('status.server'), found ? `${found.release} · ${found.protocol}` : '–'],
    [t('status.off'), found ? found.off.map((f) => t(`status.flags.${f}`)).join(', ') || t('status.nothing') : '–'],
  ]
  return (
    <GameAtmosphere>
      <main className="relative z-raised mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
        <p className="text-sm">
          <a className="text-primary underline-offset-4 hover:underline" href="/">{t('site.brand')}</a>
        </p>
        <h1 className="!m-0 !text-4xl">{t('status.title')}</h1>
        <p role="status" className="text-lg text-foreground">
          {t(status === 'asking' ? 'status.asking' : status ? 'status.up' : 'status.down')}
        </p>
        <dl className="flex flex-col gap-4">
          {rows.map(([name, value]) => (
            <div key={name}>
              <dt className="text-sm text-muted-foreground">{name}</dt>
              <dd className="text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </main>
    </GameAtmosphere>
  )
}
