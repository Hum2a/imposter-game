import { lazy, Suspense } from 'react'

import { AppErrorBoundary } from './components/AppErrorBoundary'
import { UpdateToast } from './components/UpdateToast'
import { isDiscordActivity } from './lib/discord-context'
import { countVisit } from './lib/funnel'
import { setSpeedScreen } from './lib/page-speed'
import { resolveSiteRoute } from './lib/site-routes'

// Each page is fetched when it is opened, so the front page does not carry the whole game.
const loadApp = () => import('./App.tsx')
const App = lazy(loadApp)
const loadLanding = () => import('./screens/site/LandingPage')
const LandingPage = lazy(() => loadLanding().then((m) => ({ default: m.LandingPage })))
const NotFoundPage = lazy(() => import('./screens/site/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))

const PrivacyPage = lazy(() =>
  import('./legal/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
)

const TermsPage = lazy(() =>
  import('./legal/TermsPage').then((m) => ({ default: m.TermsPage }))
)

const AboutPage = lazy(() =>
  import('./screens/site/AboutPage').then((m) => ({ default: m.AboutPage }))
)

const HowToPlayPage = lazy(() =>
  import('./screens/site/HowToPlayPage').then((m) => ({ default: m.HowToPlayPage }))
)

const InvitePage = lazy(() =>
  import('./screens/site/InvitePage').then((m) => ({ default: m.InvitePage }))
)

const TablesPage = lazy(() =>
  import('./screens/site/TablesPage').then((m) => ({ default: m.TablesPage }))
)

const ReplayPage = lazy(() =>
  import('./screens/site/ReplayPage').then((m) => ({ default: m.ReplayPage }))
)

const PlayerPage = lazy(() =>
  import('./screens/site/PlayerPage').then((m) => ({ default: m.PlayerPage }))
)

const DailyPage = lazy(() =>
  import('./screens/site/DailyPage').then((m) => ({ default: m.DailyPage }))
)

const StatusPage = lazy(() =>
  import('./screens/site/StatusPage').then((m) => ({ default: m.StatusPage }))
)

const TutorialPage = lazy(() =>
  import('./screens/site/TutorialPage').then((m) => ({ default: m.TutorialPage }))
)

const route =
  typeof window === 'undefined'
    ? 'play'
    : resolveSiteRoute(window.location.pathname, window.location.search, {
        discordActivity: isDiscordActivity(),
        mock: import.meta.env.VITE_DISCORD_MOCK === '1',
      })
// Fetch the two pages most people open now, not after the language has loaded.
if (route === 'play') void loadApp().catch(() => {})
if (route === 'landing') void loadLanding().catch(() => {})
if (isDiscordActivity()) void import('@discord/embedded-app-sdk').catch(() => {})
setSpeedScreen(route === 'landing' ? 'landing' : route === 'play' ? 'lobby' : 'other')
// Discord blocks requests to other sites, so only the website is counted.
if (typeof window !== 'undefined' && !isDiscordActivity()) countVisit(route, window.location.search)

export function Root() {
  let page
  switch (route) {
    case 'play':
      page = <App />
      break
    case 'invite':
      page = <InvitePage />
      break
    case 'tables':
      page = <TablesPage />
      break
    case 'replay':
      page = <ReplayPage />
      break
    case 'player':
      page = <PlayerPage />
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
      page = <TutorialPage />
      break
    case 'daily':
      page = <DailyPage />
      break
    case 'status':
      page = <StatusPage />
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

  return (
    <AppErrorBoundary>
      <Suspense fallback={null}>{page}</Suspense>
      <UpdateToast />
    </AppErrorBoundary>
  )
}
