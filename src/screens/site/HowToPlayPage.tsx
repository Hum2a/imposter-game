import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { SiteChrome, SiteCta } from '@/components/layout/SiteChrome'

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
  ]

  return (
    <SiteChrome>
      <h1 className="text-3xl font-semibold tracking-tight">{t('site.howTitle')}</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">{t('site.howLead')}</p>
      <ol className="mt-6 max-w-2xl list-decimal space-y-3 pl-5 text-sm leading-relaxed">
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ol>
      <div className="mt-8">
        <SiteCta href="/play">{t('site.landingPlay')}</SiteCta>
      </div>
    </SiteChrome>
  )
}
