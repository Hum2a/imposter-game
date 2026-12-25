import { initFlags } from './lib/flags'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { languageReady } from './i18n/config'
import './index.css'
import { Root } from './Root.tsx'
import { initAnalytics, trackEvent } from './lib/analytics'
import { initComfort } from './lib/comfort'
import { initInstall } from './lib/install'
import { startOffline } from './lib/offline'
import { startSpeed } from './lib/page-speed'
import { reportError } from './lib/report-error'
import { initTheme } from './lib/theme'

initAnalytics()

if (typeof window !== 'undefined') {
  // A page left open across a deploy can ask for a screen whose file is gone. The new page has it.
  window.addEventListener('vite:preloadError', (e) => {
    try {
      const last = Number(sessionStorage.getItem('imposter-reloaded-at'))
      if (Date.now() - last < 60_000) return
      sessionStorage.setItem('imposter-reloaded-at', String(Date.now()))
    } catch {
      return // Without a note of it, this could go round for ever.
    }
    e.preventDefault()
    window.location.reload()
  })
  const throttleMs = 5000
  let lastUncaughtJs = 0
  let lastUnhandledRejection = 0
  window.addEventListener('error', (e) => {
    // Other sites' scripts and browser extensions arrive without an error.
    if (e.error) reportError('script', e.error)
    const now = Date.now()
    if (now - lastUncaughtJs < throttleMs) return
    lastUncaughtJs = now
    trackEvent('ClientError', { area: 'uncaught_js' })
  })
  window.addEventListener('unhandledrejection', (e) => {
    reportError('promise', e.reason)
    const now = Date.now()
    if (now - lastUnhandledRejection < throttleMs) return
    lastUnhandledRejection = now
    trackEvent('ClientError', { area: 'unhandled_rejection' })
  })
}

void initFlags()
initTheme()
initComfort()
initInstall()
startOffline()
startSpeed()

void languageReady.then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root />
    </StrictMode>
  )
)
