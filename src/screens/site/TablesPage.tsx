import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { GameAtmosphere } from '@/components/fun/GameAtmosphere'
import { LoadFailed } from '@/components/LoadFailed'
import { ReportTable } from '@/components/ReportTable'
import StarBorder from '@/components/StarBorder'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { LANGUAGES } from '@/i18n/languages'
import { playPath } from '@/lib/party-room'
import { fetchTables, PUBLIC_QUERY, PUBLIC_SEATS, quickSeat, type TableListing } from '@/lib/public-tables'
import { wordPackLabel } from '@/lib/word-pack-i18n'

const EVERY_MS = 15_000
const CHOICES = ['any', ...LANGUAGES] as const
type Language = (typeof CHOICES)[number]

const spoken = (listing: TableListing | null, language: Language) =>
  listing?.status === 'ok' ? listing.tables.filter((x) => language === 'any' || x.language === language) : []

/** `/tables`: tables whose hosts want company. */
export function TablesPage() {
  const { t } = useTranslation()
  const [listing, setListing] = useState<TableListing | null>(null)
  const [language, setLanguage] = useState<Language>('any')
  const [noSeat, setNoSeat] = useState(false)
  const tables = spoken(listing, language)

  useEffect(() => {
    document.title = `${t('tables.title')} · Imposter`
  }, [t])

  useEffect(() => {
    let gone = false
    const look = async () => {
      if (document.hidden) return
      const found = await fetchTables()
      if (!gone) setListing(found)
    }
    void look()
    const timer = window.setInterval(() => void look(), EVERY_MS)
    return () => {
      gone = true
      window.clearInterval(timer)
    }
  }, [])

  const seatMe = async () => {
    setNoSeat(false)
    const found = await fetchTables()
    setListing(found)
    const seat = quickSeat(spoken(found, language))
    if (seat) window.location.assign(playPath(seat.code))
    else setNoSeat(true)
  }

  const nameOf = (host: string) => (host ? t('tables.host', { name: host }) : t('tables.hostless'))

  return (
    <GameAtmosphere>
      <main className="relative z-raised mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
        <a href="/" className="self-start">
          <img src="/logo.svg" alt="Imposter" width={600} height={300} className="h-auto w-40" />
        </a>
        <header className="flex flex-col gap-3">
          <h1 className="!m-0 !text-4xl">{t('tables.title')}</h1>
          <p className="max-w-xl text-base text-foreground">{t('tables.lead')}</p>
        </header>
        <div className="flex flex-wrap items-center gap-3">
          <StarBorder as="button" type="button" onClick={() => void seatMe()} className="min-h-12 px-6 text-base font-semibold">
            {t('tables.quick')}
          </StarBorder>
          <Button asChild variant="outline" className="min-h-12">
            <a href={`/play?${PUBLIC_QUERY}=1`}>{t('tables.open')}</a>
          </Button>
        </div>
        <p role="status" className="text-base text-foreground empty:hidden">
          {noSeat ? t('tables.quickNone') : ''}
        </p>
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="pb-1 text-sm font-semibold text-foreground">{t('tables.language')}</legend>
          {CHOICES.map((l) => (
            <Button
              key={l}
              type="button"
              variant={language === l ? 'default' : 'outline'}
              aria-pressed={language === l}
              className="min-h-11"
              onClick={() => setLanguage(l)}
            >
              {t(`tables.${l}`)}
            </Button>
          ))}
        </fieldset>
        {tables.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {tables.map((x) => {
              const full = x.players >= PUBLIC_SEATS
              const name = nameOf(x.host)
              return (
                <li
                  key={x.code}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-4 py-3 shadow-piece"
                >
                  <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
                    <h2 className="!m-0 !text-lg [overflow-wrap:anywhere]">{name}</h2>
                    <p className="text-sm text-muted-foreground">
                      {[
                        t('tables.players', { count: x.players }),
                        t(full ? 'tables.full' : x.playing ? 'tables.playing' : 'tables.waiting'),
                        wordPackLabel(x.packId, t),
                      ].join(' · ')}
                    </p>
                  </div>
                  <Badge variant="outline">{t(`tables.${x.language}`)}</Badge>
                  <ReportTable code={x.code} name={name} />
                  {full ? null : (
                    <Button asChild className="min-h-11">
                      <a href={playPath(x.code)} aria-label={t('tables.joinAria', { name })}>
                        {t(x.playing ? 'tables.watch' : 'tables.join')}
                      </a>
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        ) : listing === null ? (
          <div className="flex flex-col gap-3">
            <p role="status" className="sr-only">{t('tables.loading')}</p>
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-20 rounded-xl" />
            ))}
          </div>
        ) : listing.status === 'failed' ? (
          <LoadFailed
            onRetry={() => {
              setListing(null)
              void fetchTables().then(setListing)
            }}
          >
            {t('tables.failed')}
          </LoadFailed>
        ) : (
          <p role="status" className="rounded-xl border-2 border-dashed border-border px-4 py-8 text-center text-base text-foreground">
            {t(listing.status === 'ok' ? 'tables.empty' : 'tables.off')}
          </p>
        )}
      </main>
    </GameAtmosphere>
  )
}
