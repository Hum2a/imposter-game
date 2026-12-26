import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from 'radix-ui'
import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ruleLines } from '@/lib/rules'
import type { GameState } from '@/types/game'

/** This table's rules, over the game: the round carries on underneath. */
export function RulesDrawer({ gameState }: { gameState: GameState }) {
  const { t } = useTranslation()
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button type="button" variant="ghost" size="sm" className="min-h-11">
          {t('rules.open')}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-dialog bg-black/40 motion-safe:animate-in motion-safe:fade-in-0 data-[state=closed]:pointer-events-none motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:fade-out-0" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-dialog flex w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-border bg-background p-6 text-foreground shadow-xl motion-safe:animate-in motion-safe:slide-in-from-right motion-safe:duration-300 data-[state=closed]:pointer-events-none motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:slide-out-to-right motion-safe:data-[state=closed]:duration-150">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-xl font-semibold">{t('rules.title')}</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">
                {t('rules.desc')}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="outline" size="icon" className="size-11 shrink-0" aria-label={t('rules.close')}>
                <X className="size-4" aria-hidden />
              </Button>
            </Dialog.Close>
          </div>
          <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed marker:text-primary">
            {ruleLines(gameState.gameSettings, gameState.clueStrictWord === true).map((line) => (
              <li key={line.key}>{t(line.key, line.values ?? {})}</li>
            ))}
          </ol>
          <section className="flex flex-col gap-3 border-t border-border pt-4 text-sm">
            <h3 className="text-base font-semibold">{t('rules.keysTitle')}</h3>
            <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
              {(['tab', 'enter', 'arrows', 'escape'] as const).map((k) => (
                <Fragment key={k}>
                  <dt>
                    <kbd className="rounded border border-border bg-muted px-2 py-0.5 font-mono">{t(`rules.key_${k}`)}</kbd>
                  </dt>
                  <dd>{t(`rules.keyDoes_${k}`)}</dd>
                </Fragment>
              ))}
            </dl>
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
