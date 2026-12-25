import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { GameAtmosphere } from '@/components/fun/GameAtmosphere'
import { PlaygroundFrame } from '@/components/fun/PlaygroundFrame'

export function AboutPage() {
  const { t } = useTranslation()
  useEffect(() => {
    document.title = `${t('site.aboutTitle')} · Imposter`
  }, [t])

  return (
    <GameAtmosphere>
      <main className="relative z-raised mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-10">
        <p className="text-sm">
          <a className="text-primary underline-offset-4 hover:underline" href="/">{t('site.brand')}</a>
        </p>
        <h1 className="!m-0 !text-4xl">{t('site.aboutTitle')}</h1>
        <div className="flex flex-col gap-4 text-base text-foreground">
          <p>{t('site.aboutP1')}</p>
          <p>{t('site.aboutP2')}</p>
          <p>{t('site.aboutP3')}</p>
        </div>
        <PlaygroundFrame className="mt-4" />
        <p className="text-sm">
          <a className="text-primary underline-offset-4 hover:underline" href="/licences.txt">{t('site.licences')}</a>
        </p>
      </main>
    </GameAtmosphere>
  )
}
