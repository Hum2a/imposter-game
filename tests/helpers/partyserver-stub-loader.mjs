/**
 * Node module-customisation hook so unit tests can import
 * `server/src/room.ts` without the PartyServer/Workers runtime:
 *
 * - `partyserver` (a dependency of `server/`, not installed at the repo
 *   root) resolves to a tiny in-memory `Server` stub exposing the surface
 *   room.ts uses: constructor(ctx, env), `this.ctx`, `this.env` and
 *   `getConnections()`. Tests register fake connections on `_conns`.
 * - Extensionless relative imports (`./join-jwt`) get `.ts` appended,
 *   matching how wrangler/esbuild resolves them when bundling the worker.
 *
 * Register before importing room.ts:
 *   register('./helpers/partyserver-stub-loader.mjs', import.meta.url)
 *   const { ImposterRoom } = await import('../server/src/room.ts')
 */
const STUB_SOURCE = `
export class Server {
  constructor(ctx, env) {
    this.ctx = ctx
    this.env = env
    this._conns = []
  }
  getConnections() {
    return this._conns
  }
}
`

export async function resolve(specifier, context, next) {
  if (specifier === 'cloudflare:workers') {
    return { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env } }', shortCircuit: true }
  }
  if (specifier === 'partyserver') {
    return {
      url: 'data:text/javascript,' + encodeURIComponent(STUB_SOURCE),
      shortCircuit: true,
    }
  }
  try {
    return await next(specifier, context)
  } catch (err) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !/\.[a-z]+$/i.test(specifier)
    ) {
      return next(specifier + '.ts', context)
    }
    throw err
  }
}
