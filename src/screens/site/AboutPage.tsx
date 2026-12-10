import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import FadeContent from '@/components/FadeContent'
import DecryptedText from '@/components/DecryptedText'
import SplitText from '@/components/SplitText'
import { GameAtmosphere } from '@/components/fun/GameAtmosphere'
import { PlaygroundFrame } from '@/components/fun/PlaygroundFrame'

export function AboutPage() {
  const { t } = useTranslation()
  useEffect(() => {
    document.title = `${t('site.aboutTitle')} · Imposter`
  }, [t])

  return (
    <GameAtmosphere particles>
      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-10">
        <p className="text-sm">
          <a className="text-primary underline-offset-4 hover:underline" href="/">{t('site.brand')}</a>
        </p>
        <h1 className="text-4xl font-semibold">
          <SplitText text={t('site.aboutTitle')} className="text-4xl font-semibold" />
        </h1>
        <FadeContent className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>{t('site.aboutP1')}</p>
          <p>
            <DecryptedText text={t('site.aboutP2')} animateOn="hover" />
          </p>
          <p>{t('site.aboutP3')}</p>
        </FadeContent>
        <PlaygroundFrame id="party-join-handoff" className="mt-4" />
      </main>
    </GameAtmosphere>
  )
}
