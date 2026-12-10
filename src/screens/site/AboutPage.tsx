import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { SiteChrome } from '@/components/layout/SiteChrome'

export function AboutPage() {
  const { t } = useTranslation()
  useEffect(() => {
    document.title = `${t('site.aboutTitle')} · Imposter`
  }, [t])

  return (
    <SiteChrome>
      <h1 className="text-3xl font-semibold tracking-tight">{t('site.aboutTitle')}</h1>
      <div className="mt-4 max-w-2xl space-y-4 text-sm leading-relaxed text-muted-foreground">
        <p>{t('site.aboutP1')}</p>
        <p>{t('site.aboutP2')}</p>
        <p>{t('site.aboutP3')}</p>
      </div>
    </SiteChrome>
  )
}
