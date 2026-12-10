import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const LINKS = [
  { href: '/play', key: 'navPlay' },
  { href: '/how-to-play', key: 'navHow' },
  { href: '/about', key: 'navAbout' },
] as const

export function SiteChrome({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <a
        href="#site-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        {t('site.skipToContent')}
      </a>
      <header className="border-b border-border/80 bg-card/70">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <a href="/" className="text-base font-semibold tracking-tight text-foreground">
            {t('site.brand')}
          </a>
          <nav aria-label={t('site.navLabel')} className="flex flex-wrap items-center gap-2">
            {LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-md px-2 py-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {t(`site.${link.key}`)}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main id="site-main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-8">
        {children}
      </main>
      <footer className="border-t border-border/80 px-4 py-6 text-center text-xs text-muted-foreground">
        <a className="underline-offset-4 hover:underline" href="/terms">
          {t('site.navTerms')}
        </a>
        <span aria-hidden> · </span>
        <a className="underline-offset-4 hover:underline" href="/privacy">
          {t('site.navPrivacy')}
        </a>
      </footer>
    </div>
  )
}

export function SiteCta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={cn(buttonVariants({ size: 'lg' }), 'min-h-11')}>
      {children}
    </a>
  )
}
