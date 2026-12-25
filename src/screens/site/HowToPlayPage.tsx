import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import StarBorder from '@/components/StarBorder'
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
    <GameAtmosphere>
      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-10">
        <p className="text-sm">
          <a className="text-primary underline-offset-4 hover:underline" href="/">{t('site.brand')}</a>
        </p>
        <h1 className="!mx-0 !mb-0 !mt-3 !text-4xl sm:!text-5xl">{t('site.howTitle')}</h1>
        <p className="max-w-2xl pt-3 text-base text-muted-foreground">{t('site.howLead')}</p>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2">
          {rules.map((rule, index) => (
            <li
              key={rule}
              className="flex items-start gap-4 rounded-xl border border-border bg-card p-4 text-base sm:odd:last:col-span-2 text-foreground shadow-[0_3px_0_var(--card-edge)]"
            >
              <span aria-hidden className="font-display text-3xl leading-none text-primary">
                {index + 1}
              </span>
              <span>{rule}</span>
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
