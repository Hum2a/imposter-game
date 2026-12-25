import { createRoot } from 'react-dom/client'

import { ComfortControls } from '@/components/ComfortControls'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { ThemeToggle } from '@/components/ThemeToggle'
import { languageReady } from '@/i18n/config'
import { initComfort } from '@/lib/comfort'
import { initTheme } from '@/lib/theme'
import '../src/index.css'
import { Movements } from './motions'
import { PIECES } from './pieces'

initTheme()
initComfort()

const page = (
  <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10">
    <header className="flex flex-wrap items-center gap-3">
      <h1 className="!m-0 flex-1">Gallery</h1>
      <ThemeToggle />
      <LanguageSwitcher />
      <ComfortControls />
    </header>
    <nav aria-label="Components" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {PIECES.map((p) => (
        <a key={p.name} href={`#${p.name}`} className="text-primary underline underline-offset-4">
          {p.name}
        </a>
      ))}
      <a href="#Movement" className="text-primary underline underline-offset-4">Movement</a>
    </nav>
    {PIECES.map((p) => (
      <section key={p.name} id={p.name} className="flex flex-col gap-3">
        <h2 className="!m-0">{p.name}</h2>
        <p className="font-mono text-xs text-muted-foreground">{p.file}</p>
        <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs text-foreground">{p.use}</pre>
        <div data-piece={p.name} className="relative flex flex-col gap-4 rounded-lg border border-border bg-background p-4">
          {p.show}
        </div>
      </section>
    ))}
    <Movements />
  </main>
)

void languageReady.then(() => createRoot(document.getElementById('root')!).render(page))
