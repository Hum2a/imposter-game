import { lazy, Suspense } from 'react'

import { AppErrorBoundary } from './components/AppErrorBoundary'
import App from './App.tsx'
import { isDiscordActivity } from './lib/discord-context'
import { resolveSiteRoute } from './lib/site-routes'
import { PrivacyPage } from './legal/PrivacyPage'
import { TermsPage } from './legal/TermsPage'
import { AboutPage } from './screens/site/AboutPage'
import { HowToPlayPage } from './screens/site/HowToPlayPage'
import { InvitePage } from './screens/site/InvitePage'
import { LandingPage } from './screens/site/LandingPage'
import { NotFoundPage } from './screens/site/NotFoundPage'

const DailyPage = lazy(() =>
  import('./screens/site/DailyPage').then((m) => ({ default: m.DailyPage }))
)

const TutorialPage = lazy(() =>
  import('./screens/site/TutorialPage').then((m) => ({ default: m.TutorialPage }))
)

export function Root() {
  const route =
    typeof window === 'undefined'
      ? 'play'
      : resolveSiteRoute(window.location.pathname, window.location.search, {
          discordActivity: isDiscordActivity(),
          mock: import.meta.env.VITE_DISCORD_MOCK === '1',
        })

  let page
  switch (route) {
    case 'play':
      page = <App />
      break
    case 'invite':
      page = <InvitePage />
      break
    case 'landing':
      page = <LandingPage />
      break
    case 'about':
      page = <AboutPage />
      break
    case 'how-to-play':
      page = <HowToPlayPage />
      break
    case 'tutorial':
      page = (
        <Suspense fallback={null}>
          <TutorialPage />
        </Suspense>
      )
      break
    case 'daily':
      page = (
        <Suspense fallback={null}>
          <DailyPage />
        </Suspense>
      )
      break
    case 'terms':
      page = <TermsPage />
      break
    case 'privacy':
      page = <PrivacyPage />
      break
    default:
      page = <NotFoundPage />
  }

  return <AppErrorBoundary>{page}</AppErrorBoundary>
}
