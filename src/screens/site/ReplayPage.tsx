import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { GameAtmosphere } from '@/components/fun/GameAtmosphere'
import { LoadFailed } from '@/components/LoadFailed'
import { ReplayViewer } from '@/components/ReplayViewer'
import StarBorder from '@/components/StarBorder'
import { Skeleton } from '@/components/ui/skeleton'
import { fetchReplay, replayIdFromPath, type Replay } from '@/lib/replay'

type Found = { replay: Replay; expiresAt: number } | 'loading' | 'gone' | 'failed'

/** `/replay/<id>`: a round somebody who played it chose to share. */
export function ReplayPage() {
  const { t, i18n } = useTranslation()
  const [id] = useState(() => replayIdFromPath(window.location.pathname))
  const [found, setFound] = useState<Found>(id ? 'loading' : 'gone')
  const [tries, setTries] = useState(0)
  const heading = t(typeof found === 'string' ? `replay.${found}` : 'replay.title')

  useEffect(() => {
    document.title = `${heading} · Imposter`
  }, [heading])

  useEffect(() => {
    if (!id) return
    // Shared with whoever has the link, not with search engines.
    const tag = document.createElement('meta')
    tag.name = 'robots'
    tag.content = 'noindex'
    document.head.append(tag)
    let left = false
    void fetchReplay(id).then(
      (r) => !left && setFound(r ?? 'gone'),
      () => !left && setFound('failed')
    )
    return () => {
      left = true
      tag.remove()
    }
  }, [id, tries])

  return (
    <GameAtmosphere>
      <main className="relative z-raised mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-10">
        <a href="/" className="self-start">
          <img src="/logo.svg" alt="Imposter" width={600} height={300} className="h-auto w-40" />
        </a>
        <h1 aria-live="polite" className="!m-0 !text-3xl sm:!text-4xl">
          {heading}
        </h1>
        {found === 'loading' ? (
          <Skeleton className="h-[34rem] rounded-xl" />
        ) : found === 'failed' ? (
          <LoadFailed
            onRetry={() => {
              setFound('loading')
              setTries(tries + 1)
            }}
          >
            {t('replay.failedDesc')}
          </LoadFailed>
        ) : found === 'gone' ? (
          <p className="text-base text-foreground">{t('replay.goneDesc')}</p>
        ) : (
          <>
            <p className="text-base text-foreground">{t('replay.intro')}</p>
            <div className="rounded-xl border border-border bg-card p-4 shadow-piece sm:p-6">
              <ReplayViewer replay={found.replay} />
            </div>
            <p className="text-sm text-foreground">
              {t('replay.until', {
                date: new Date(found.expiresAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' }),
              })}
            </p>
          </>
        )}
        <StarBorder as="a" href="/play" className="inline-flex min-h-12 items-center self-start px-6 text-base font-semibold">
          {t('site.landingPlay')}
        </StarBorder>
      </main>
    </GameAtmosphere>
  )
}
