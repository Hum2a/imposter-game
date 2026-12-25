import type { CDPSession, Page } from '@playwright/test'

/** What a page holds on to right now. */
export type Held = {
  heapMB: number
  nodes: number
  detached: number
  listeners: number
  documents: number
  canvases: number
  sockets: number
  sounds: number
  intervals: number
  urls: number
}

/** Keeps count of what the browser itself does not report. Call before opening the page. */
export async function watchLeaks(page: Page): Promise<CDPSession> {
  await page.addInitScript(() => {
    const open = { intervals: new Set<unknown>(), urls: new Set<string>() }
    Object.assign(window, { __open: open })
    const { setInterval, clearInterval } = window
    window.setInterval = ((...args: Parameters<typeof setInterval>) => {
      const id = setInterval(...args)
      open.intervals.add(id)
      return id
    }) as typeof window.setInterval
    window.clearInterval = (id) => {
      open.intervals.delete(id)
      clearInterval(id)
    }
    const { createObjectURL, revokeObjectURL } = URL
    URL.createObjectURL = (thing) => {
      const url = createObjectURL.call(URL, thing)
      open.urls.add(url)
      return url
    }
    URL.revokeObjectURL = (url) => {
      open.urls.delete(url)
      revokeObjectURL.call(URL, url)
    }
  })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  return cdp
}

/** How many of a kind of object survive a clean-up. */
// `queryObjects` also finds the prototypes themselves, which refuse questions.
export async function alive(cdp: CDPSession, prototype: string, only = 'true'): Promise<number> {
  const group = { objectGroup: 'leaks' }
  const { result } = await cdp.send('Runtime.evaluate', { expression: prototype, ...group })
  const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: result.objectId!, ...group })
  const said = await cdp.send('Runtime.callFunctionOn', {
    objectId: objects.objectId!,
    functionDeclaration: `function () { return this.filter((x) => { try { return ${only} } catch { return false } }).length }`,
    returnByValue: true,
  })
  await cdp.send('Runtime.releaseObjectGroup', group)
  return said.result.value as number
}

export async function held(cdp: CDPSession): Promise<Held> {
  // Twice: the first round of cleaning lets go of things the second can take.
  for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  const metric = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0
  const open = await cdp.send('Runtime.evaluate', { expression: '({ intervals: __open.intervals.size, urls: __open.urls.size })', returnByValue: true })
  return {
    heapMB: Math.round((metric('JSHeapUsedSize') / 1024 / 1024) * 10) / 10,
    nodes: metric('Nodes'),
    detached: await alive(cdp, 'Element.prototype', '!x.isConnected'),
    listeners: metric('JSEventListeners'),
    documents: metric('Documents'),
    canvases: await alive(cdp, 'HTMLCanvasElement.prototype'),
    sockets: await alive(cdp, 'WebSocket.prototype', 'x.readyState < 2'),
    sounds: await alive(cdp, 'AudioContext.prototype'),
    ...(open.result.value as { intervals: number; urls: number }),
  }
}

/** The whole heap, to open in Chrome's Memory tab. */
export async function heapSnapshot(cdp: CDPSession): Promise<string> {
  const parts: string[] = []
  const add = ({ chunk }: { chunk: string }) => void parts.push(chunk)
  cdp.on('HeapProfiler.addHeapSnapshotChunk', add)
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false })
  cdp.off('HeapProfiler.addHeapSnapshotChunk', add)
  return parts.join('')
}
