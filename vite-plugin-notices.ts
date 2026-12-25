import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'

/** Copied into this repository, so no package carries their licence. See docs/LICENCES.md. */
const COPIED = [
  ['React Bits (changed for this game)', 'https://reactbits.dev', 'licences/react-bits.txt'],
  ['Magic UI: Border Beam', 'https://magicui.design', 'licences/magic-ui.txt'],
  ['shadcn/ui', 'https://ui.shadcn.com', 'licences/shadcn-ui.txt'],
] as const
/** Fonts and styles arrive through CSS, and the toy while building, where the bundler does not name them. */
const ALWAYS = ['@fontsource/alfa-slab-one', '@fontsource/courier-prime', '@fontsource/opendyslexic', '@hum2a/playground', 'tailwindcss']

/** `…/node_modules/@a/b/dist/x.js` → `…/node_modules/@a/b` */
export const packageFolder = (id: string): string | null => /^\0?(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(id)?.[1] ?? null

export function noticeFor(folder: string): { title: string; text: string } {
  const { name, version, license, author, homepage } = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'))
  const file = readdirSync(folder).find((f) => /^(licen[cs]e|copying)/i.test(f))
  const by = typeof author === 'string' ? author.replace(/\s*<.*?>/, '') : author?.name
  return {
    title: `${name} ${version} (${license})`,
    text: file ? readFileSync(path.join(folder, file), 'utf8').replace(/\r\n/g, '\n').trim() : `Licence: ${license}.${by ? ` By ${by}.` : ''}${homepage ? ` ${homepage}` : ''}`,
  }
}

/** One entry per licence text, with everything that shares it. */
export function notices(folders: Iterable<string>): string {
  const byText = new Map<string, string[]>()
  const add = (title: string, text: string) => byText.set(text, [...(byText.get(text) ?? []), title])
  for (const [title, from, file] of COPIED) add(`${title}, ${from}`, readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim())
  for (const folder of [...new Set(folders)].sort()) {
    const { title, text } = noticeFor(folder)
    add(title, text)
  }
  return `Imposter is built with the work of these people. Thank you.\n\n${[...byText].map(([text, titles]) => `${'='.repeat(72)}\n${[...new Set(titles)].join('\n')}\n\n${text}\n`).join('\n')}`
}

/** Writes /licences.txt from what really is in the build. */
export function noticesPlugin(): Plugin {
  return {
    name: 'notices',
    apply: 'build',
    generateBundle(_, bundle) {
      const folders = Object.values(bundle).flatMap((f) => (f.type === 'chunk' ? f.moduleIds : [])).flatMap((id) => packageFolder(id) ?? []).filter((f) => existsSync(path.join(f, 'package.json')))
      this.emitFile({ type: 'asset', fileName: 'licences.txt', source: notices([...folders, ...ALWAYS.map((name) => path.resolve('node_modules', name))]) })
    },
  }
}
