import type { Plugin } from 'vite'
import { START_SCRIPT } from './src/lib/themes.ts'

/** The two fonts on every screen. Fetched straight away, not after the styles have been read. */
const EARLY = /\/(alfa-slab-one-latin-400|public-sans-latin-wght)-normal-[^/]*\.woff2$/

/** What has to happen before the first paint: the right theme, and the fonts on their way. */
export function startPlugin(): Plugin {
  return {
    name: 'start',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, { bundle }) => [
        { tag: 'script', children: START_SCRIPT, injectTo: 'head-prepend' },
        ...Object.keys(bundle ?? {})
          .filter((file) => EARLY.test(file))
          .map((file) => ({ tag: 'link', attrs: { rel: 'preload', href: `/${file}`, as: 'font', type: 'font/woff2', crossorigin: true }, injectTo: 'head' as const })),
      ],
    },
  }
}
