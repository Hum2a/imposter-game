import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import GlareHover from '@/components/GlareHover'
import PixelCard from '@/components/PixelCard'
import StarBorder from '@/components/StarBorder'
import TextPressure from '@/components/TextPressure'
import { GameAtmosphere } from '@/components/fun/GameAtmosphere'

export function HowToPlayPage() {
  const { t } = useTranslation()
  useEffect(() => {
    document.title = `${t('site.howTitle')} · Imposter`
  }, [t])

  const rules = [
    t('site.howRule1'),
    t('site.howRule2'),
    t('site.howRule3'),
    t('site.howRule4'),
    t('site.howRule5'),
    t('site.howRule6'),
    t('site.howRule7'),
  ]

  return (
    <GameAtmosphere particles>
      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-10">
        <p className="text-sm">
          <a className="text-primary underline-offset-4 hover:underline" href="/">{t('site.brand')}</a>
        </p>
        <h1 className="mt-3 h-24 max-w-xl">
          <span className="sr-only">{t('site.howTitle')}</span>
          <span aria-hidden="true" className="block">
            <TextPressure text={t('site.howTitle')} className="h-24" />
          </span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t('site.howLead')}</p>
        <PixelCard className="mt-6 h-24 max-w-xs rounded-xl">
          <p className="p-4 text-sm font-semibold text-primary">{t('site.howPixelLabel')}</p>
        </PixelCard>
        <ol className="mt-6 space-y-3">
          {rules.map((rule, index) => (
            <li key={rule}>
              <GlareHover className="block rounded-xl border border-border/70 bg-card/85 p-4 text-sm leading-relaxed text-foreground">
                <span className="mr-2 font-semibold text-primary">{index + 1}.</span>
                {rule}
              </GlareHover>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <StarBorder as="a" href="/play" className="inline-flex min-h-11 items-center px-5 text-sm font-semibold">
            {t('site.landingPlay')}
          </StarBorder>
          <a className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline" href="/tutorial">
            {t('tutorial.open')}
          </a>
        </div>
      </main>
    </GameAtmosphere>
  )
}
