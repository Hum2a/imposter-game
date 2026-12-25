/** How saved profiles sign in. Apart from the client so `tests/signin.test.ts` can try the real thing. */
export const AUTH_OPTIONS = {
  /**
   * The address after signing in carries a one-time code that only the browser that asked can use,
   * instead of the sign-in itself, which would end up in history and could be copied out of a link.
   */
  flowType: 'pkce',
  /** Without a server of our own, the browser's storage is the only place. Only our scripts may run (docs/SECURITY_HEADERS.md). */
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: true,
} as const
