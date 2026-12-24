import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { TutorialRound } from '@/components/TutorialRound'
import { GameAtmosphere } from '@/components/fun/GameAtmosphere'

export function TutorialPage() {
  const { t } = useTranslation()
  useEffect(() => {
    document.title = `${t('tutorial.pageTitle')} · Imposter`
  }, [t])

  return (
    <GameAtmosphere particles>
      <main className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-10">
        <p className="text-sm">
          <a className="text-primary underline-offset-4 hover:underline" href="/">
            {t('site.brand')}
          </a>
        </p>
        <TutorialRound
          exitLabel={t('tutorial.playNow')}
          onExit={() => window.location.assign('/play')}
        />
      </main>
    </GameAtmosphere>
  )
}
