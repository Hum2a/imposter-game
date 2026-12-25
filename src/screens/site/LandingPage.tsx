import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import Magnet from '@/components/Magnet'
import SpotlightCard from '@/components/SpotlightCard'
import StarBorder from '@/components/StarBorder'
import { GameAtmosphere } from '@/components/fun/GameAtmosphere'
import { SuspectTable } from '@/components/fun/SuspectTable'
import { ComfortControls } from '@/components/ComfortControls'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { RecentTables } from '@/components/RecentTables'
import { InviteQr } from '@/components/InviteQr'
import { buildWebInviteUrl, playPath } from '@/lib/party-room'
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
    <GameAtmosphere>
      <a
        href="#site-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        {t('site.skipToContent')}
      </a>
      <header className="relative z-10 border-b border-border/60 bg-background/50 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <a href="/" className="font-display text-lg text-foreground">
            {t('site.brand')}
          </a>
          <nav aria-label={t('site.navLabel')} className="flex flex-wrap items-center gap-3 text-sm">
            <a className="underline-offset-4 hover:underline" href="/play">{t('site.navPlay')}</a>
            <a className="underline-offset-4 hover:underline" href="/tables">{t('tables.nav')}</a>
            <a className="underline-offset-4 hover:underline" href="/daily">{t('daily.title')}</a>
            <a className="underline-offset-4 hover:underline" href="/how-to-play">{t('site.navHow')}</a>
            <a className="underline-offset-4 hover:underline" href="/about">{t('site.navAbout')}</a>
            <LanguageSwitcher />
            <ComfortControls />
          </nav>
        </div>
      </header>
      <main id="site-main" className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-10">
        <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_1fr]">
          <div>
        <h1 className="!m-0 max-w-3xl !text-4xl sm:!text-5xl">{t('site.landingTitle')}</h1>
        <p className="max-w-xl pt-4 text-base">
          {t('site.landingLead')}
        </p>
        <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <Magnet padding={40} magnetStrength={3}>
            <StarBorder as="a" href="/play" thickness={2} className="inline-flex min-h-11 items-center px-6 text-sm font-semibold">
              {t('site.landingPlay')}
            </StarBorder>
          </Magnet>
          <a className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline" href="/tables">
            {t('tables.find')}
          </a>
          <a className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline" href="/tutorial">
            {t('tutorial.open')}
          </a>
          {resume ? (
            <a className="text-sm font-medium text-primary underline-offset-4 hover:underline" href={playPath(resume)}>
              {t('site.landingResume', { code: resume })}
            </a>
          ) : null}
        </div>
        {resume ? (
          <InviteQr
            className="mt-4"
            url={buildWebInviteUrl(resume)}
            code={resume}
          />
        ) : null}
          </div>
          <SuspectTable className="w-full" />
        </div>
        <RecentTables className="mt-6 max-w-md" />
        <p className="mt-8 flex items-baseline gap-2 text-sm text-muted-foreground">
          <span className="font-display text-3xl text-foreground">3</span>
          <span>{t('site.playerSweetSpot')}</span>
        </p>
        <section className="mt-8 grid gap-4 md:grid-cols-3" aria-label={t('site.stepsLabel')}>
          {steps.map((step) => (
            <SpotlightCard key={step.title} className="rounded-xl border border-border/70 bg-card/80 p-4">
              <h2 className="text-lg font-semibold">{step.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
            </SpotlightCard>
          ))}
        </section>
      </main>
      <footer className="relative z-10 border-t border-border/60 px-4 py-6 text-center text-xs text-muted-foreground">
        <a className="underline-offset-4 hover:underline" href="/terms">{t('site.navTerms')}</a>
        <span aria-hidden> · </span>
        <a className="underline-offset-4 hover:underline" href="/privacy">{t('site.navPrivacy')}</a>
      </footer>
    </GameAtmosphere>
  )
}
