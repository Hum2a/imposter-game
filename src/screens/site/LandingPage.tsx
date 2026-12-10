import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { SiteChrome, SiteCta } from '@/components/layout/SiteChrome'
import { peekStoredWebLobbyCode } from '@/lib/web-session'

export function LandingPage() {
  const { t } = useTranslation()
  const resume = peekStoredWebLobbyCode()

  useEffect(() => {
    document.title = t('site.landingTitle')
  }, [t])

  const steps = [
    { title: t('site.step1Title'), body: t('site.step1Body') },
    { title: t('site.step2Title'), body: t('site.step2Body') },
    { title: t('site.step3Title'), body: t('site.step3Body') },
  ]

  return (
    <SiteChrome>
      <section className="flex flex-col gap-6 py-6 sm:py-10">
        <p className="text-sm font-medium uppercase tracking-wide text-primary">{t('site.landingKicker')}</p>
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          {t('site.landingTitle')}
        </h1>
        <p className="max-w-xl text-base text-muted-foreground">{t('site.landingLead')}</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <SiteCta href="/play">{t('site.landingPlay')}</SiteCta>
          {resume ? (
            <SiteCta href={`/?room=${resume}`}>{t('site.landingResume', { code: resume })}</SiteCta>
          ) : null}
          <a
            href="/how-to-play"
            className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('site.navHow')}
          </a>
        </div>
      </section>
      <section className="grid gap-4 pb-8 md:grid-cols-3" aria-label={t('site.stepsLabel')}>
        {steps.map((step) => (
          <Card key={step.title}>
            <CardHeader>
              <CardTitle className="text-lg">{step.title}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">{step.body}</CardContent>
          </Card>
        ))}
      </section>
    </SiteChrome>
  )
}
