/**
 * PartySocket's default route is `/parties/main/:room`.
 * Discord Activities map the prefix `/party` at the iframe host. Depending on
 * the proxy, that prefix is either stripped (`/parties/main/:room` arrives) or
 * left in place (`/party/parties/main/:room`). Very old clients used `/party/:room`.
 */
export function normalizePartyPathname(pathname: string): string {
  if (pathname !== '/party' && !pathname.startsWith('/party/')) return pathname
  const rest = pathname.slice('/party'.length)
  if (rest === '' || rest === '/') return '/parties/main'
  if (rest === '/parties' || rest.startsWith('/parties/')) return rest
  return `/parties/main${rest}`
}
