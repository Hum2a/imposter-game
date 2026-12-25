import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

/** Pages that are worth something without internet, plus the game, which says it is offline. */
const PAGES = ['LandingPage', 'App', 'DailyPage', 'TutorialPage', 'HowToPlayPage', 'ComfortMenu']
const ICONS = ['/favicon.svg', '/icon-192.png', '/manifest.webmanifest']

export type BuiltFile = { type: 'chunk' | 'asset'; fileName: string; name?: string; isEntry?: boolean; imports?: string[] }

/** The front page, the pages above, everything they need at the start, the styles and the everyday fonts. */
export function offlineFiles(built: readonly BuiltFile[]): string[] {
  const byName = new Map(built.map((f) => [f.fileName, f]))
  const wanted = new Set<string>()
  const add = (file: BuiltFile | undefined) => {
    if (!file || wanted.has(file.fileName)) return
    wanted.add(file.fileName)
    file.imports?.forEach((name) => add(byName.get(name)))
  }
  for (const file of built) {
    if (file.type === 'chunk' ? file.isEntry || PAGES.includes(file.name ?? '') : /\.css$|\/(?!opendyslexic)[a-z-]+-latin-(?:\d+|wght)-normal-[^/]*\.woff2$/.test(file.fileName)) add(file)
  }
  return ['/', ...ICONS, ...[...wanted].sort().map((name) => `/${name}`)]
}

/** Writes /sw.js, with a new version for every build that changed. */
export function offlinePlugin(release: string): Plugin {
  return {
    name: 'offline-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = offlineFiles(Object.values(bundle) as BuiltFile[])
      const version = `${release}-${createHash('sha256').update(files.join()).digest('hex').slice(0, 8)}`
      const source = readFileSync('src/offline-worker.js', 'utf8')
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}
