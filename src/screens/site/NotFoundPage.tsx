import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { SiteChrome, SiteCta } from '@/components/layout/SiteChrome'

export function NotFoundPage() {
  const { t } = useTranslation()
  useEffect(() => {
    document.title = `${t('site.notFoundTitle')} · Imposter`
  }, [t])

  return (
    <SiteChrome>
      <p className="text-sm font-medium uppercase tracking-wide text-primary">{t('site.notFoundCode')}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{t('site.notFoundTitle')}</h1>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">{t('site.notFoundBody')}</p>
      <div className="mt-6">
        <SiteCta href="/">{t('site.notFoundHome')}</SiteCta>
      </div>
    </SiteChrome>
  )
}
