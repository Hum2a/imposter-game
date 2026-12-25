/**
 * Keeps enough of the game on the device to open without internet. `vite-plugin-offline.ts` fills in
 * the version and the file list, and writes this to /sw.js. It never answers for the game server.
 */
const VERSION = '__VERSION__'
const FILES = __FILES__
const CACHE = `imposter-${VERSION}`
const SLOW_MS = 5000

const isPage = (res) => (res.headers.get('content-type') ?? '').includes('text/html')
const isAsset = (url) => url.origin === location.origin && url.pathname.startsWith('/assets/')

/** Hosts mark files as differing by who asks (`Vary`). Ours never do, and minding it would leave a blank page. */
const find = (what) => caches.match(what, { ignoreVary: true })

/** A missing file comes back as the front page, so check what arrived before keeping it. */
async function keep(url) {
  const res = await fetch(url)
  if (res.ok && !isPage(res)) await (await caches.open(CACHE)).put(url, res.clone())
  return res
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const ours = (await caches.keys()).filter((name) => name.startsWith('imposter-'))
      // The version before stays, for a tab that is still in the middle of a round on it.
      await Promise.all(ours.filter((name) => name !== CACHE).slice(0, -1).map((name) => caches.delete(name)))
      await self.clients.claim()
    })()
  )
})

self.addEventListener('message', (event) => {
  const { type, urls } = event.data ?? {}
  if (type === 'VERSION') event.ports[0]?.postMessage(VERSION)
  if (type === 'TAKE_OVER') void self.skipWaiting()
  // What the page fetched before this worker existed, such as its language.
  if (type === 'KEEP' && Array.isArray(urls)) {
    event.waitUntil(
      Promise.all(
        urls.filter((url) => isAsset(new URL(url))).map(async (url) => (await find(url)) ?? keep(url).catch(() => {}))
      )
    )
  }
})

/** The newest page when there is internet, and the saved one when there is none or it takes too long. */
async function openPage(request) {
  const saved = () => find('/')
  const fresh = fetch(request)
  const slow = new Promise((resolve) => setTimeout(resolve, SLOW_MS)).then(saved)
  try {
    return (await Promise.race([fresh, slow])) ?? (await fresh)
  } catch {
    return (await saved()) ?? Response.error()
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  if (request.mode === 'navigate') event.respondWith(openPage(request))
  // Built files never change under the same name.
  else if (isAsset(url)) event.respondWith(find(request).then((hit) => hit ?? keep(request.url)))
  else if (FILES.includes(url.pathname)) event.respondWith(fetch(request).catch(async () => (await find(url.pathname)) ?? Response.error()))
})
