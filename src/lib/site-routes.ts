export type SiteRoute = 'play' | 'invite' | 'tables' | 'replay' | 'player' | 'landing' | 'about' | 'how-to-play' | 'tutorial' | 'daily' | 'status' | 'terms' | 'privacy' | 'not-found'

export function normalizeSitePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

/**
 * Discord Activities and automated tests load `/` and must land in the game.
 * A shared `?room=` link does too. Everyone else sees the landing page first.
 */
export function resolveSiteRoute(
  pathname: string,
  search: string,
  opts: { discordActivity: boolean; mock: boolean }
): SiteRoute {
  const path = normalizeSitePath(pathname)
  if (path === '/play') return 'play'
  if (path.startsWith('/play/')) return 'invite'
  if (path.startsWith('/player/')) return 'player'
  if (path.startsWith('/replay/')) return 'replay'
  if (path === '/tables') return 'tables'
  if (path === '/about') return 'about'
  if (path === '/how-to-play') return 'how-to-play'
  if (path === '/tutorial') return 'tutorial'
  if (path === '/daily') return 'daily'
  if (path === '/status') return 'status'
  if (path === '/terms') return 'terms'
  if (path === '/privacy') return 'privacy'
  if (path !== '/') return 'not-found'

  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  // `?landing` lets the picture tests see the front page in a mock build.
  if (opts.discordActivity || (opts.mock && !params.has('landing'))) return 'play'
  if (params.get('room')?.trim()) return 'play'
  return 'landing'
}
