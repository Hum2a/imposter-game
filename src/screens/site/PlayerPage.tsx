import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Avatar } from '@/components/Avatar'
import { GameAtmosphere } from '@/components/fun/GameAtmosphere'
import { RecordCard } from '@/components/RecordCard'
import StarBorder from '@/components/StarBorder'
import { fetchSharedProfile, shareIdFromPath, type SharedProfile } from '@/lib/profile-share'

/** `/player/<share id>`: a record its owner chose to share. */
export function PlayerPage() {
  const { t } = useTranslation()
  const [id] = useState(() => shareIdFromPath(window.location.pathname))
  const [profile, setProfile] = useState<SharedProfile | null | undefined>(id ? undefined : null)
  const heading = profile ? t('record.titleFor', { name: profile.name }) : t(profile === null ? 'record.gone' : 'record.loading')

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
    void fetchSharedProfile(id).then(
      (found) => !left && setProfile(found),
      () => !left && setProfile(null)
    )
    return () => {
      left = true
      tag.remove()
    }
  }, [id])

  return (
    <GameAtmosphere>
      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10">
        <a href="/" className="self-start">
          <img src="/logo.svg" alt="Imposter" width={600} height={300} className="h-auto w-40" />
        </a>
        <header className="flex items-center gap-4">
          {profile ? <Avatar user={{ id: profile.name, name: profile.name, avatar: profile.avatar }} size={80} /> : null}
          <h1 aria-live="polite" className="!m-0 min-w-0 !text-3xl [overflow-wrap:anywhere] sm:!text-4xl">
            {heading}
          </h1>
        </header>
        {profile ? (
          <div className="rounded-xl border border-border bg-card p-5 shadow-[0_4px_0_var(--card-edge)]">
            <RecordCard rounds={profile.rounds} />
          </div>
        ) : profile === null ? (
          <p className="text-base text-foreground">{t('record.goneDesc')}</p>
        ) : null}
        <StarBorder as="a" href="/play" className="inline-flex min-h-12 items-center self-start px-6 text-base font-semibold">
          {t('site.landingPlay')}
        </StarBorder>
      </main>
    </GameAtmosphere>
  )
}
