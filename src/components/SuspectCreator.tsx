import { ChevronLeft, ChevronRight, Dices } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SuspectAvatar } from '@/components/SuspectAvatar'
import { Button } from '@/components/ui/button'
import {
  parseSuspect,
  randomSuspect,
  SUSPECT_LAYERS,
  SUSPECT_PARTS,
  suspectFor,
  suspectToken,
  type SuspectPart,
} from '@/lib/suspect-avatar'

type SuspectCreatorProps = {
  /** The avatar in use; anything that is not a suspect starts from the player's own default. */
  value: string | null
  playerId: string
  onChange: (token: string) => void
  disabled?: boolean
}

/** Build a character layer by layer. Nobody else sees it until it is saved. */
export function SuspectCreator({ value, playerId, onChange, disabled }: SuspectCreatorProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(() => parseSuspect(value) ?? suspectFor(playerId))
  const saved = value === suspectToken(draft)
  const turn = (part: SuspectPart, by: number) =>
    setDraft((d) => ({ ...d, [part]: (d[part] + by + SUSPECT_PARTS[part]) % SUSPECT_PARTS[part] }))

  return (
    <section aria-labelledby="suspect-title" className="flex flex-col gap-3">
      <p id="suspect-title" className="font-medium text-foreground">
        {t('suspect.title')}
      </p>
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
        <div className="flex shrink-0 flex-col items-center gap-3">
          <SuspectAvatar suspect={draft} size={136} className="border-4 border-border" />
          <Button type="button" variant="outline" className="min-h-11" disabled={disabled} onClick={() => setDraft(randomSuspect())}>
            <Dices aria-hidden />
            {t('suspect.random')}
          </Button>
        </div>
        <div className="flex w-full min-w-0 max-w-sm flex-col gap-2">
          {SUSPECT_LAYERS.map((part) => {
            const name = t(`suspect.${part}`)
            return (
              <div key={part} role="group" aria-label={name} className="flex items-center gap-2">
                <Button type="button" variant="outline" size="icon" className="size-11" disabled={disabled} aria-label={t('suspect.previous', { part: name })} onClick={() => turn(part, -1)}>
                  <ChevronLeft aria-hidden />
                </Button>
                <p className="flex min-w-0 flex-1 items-baseline justify-center gap-2 text-foreground" aria-live="polite">
                  <span className="font-medium">{name}</span>
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {t('suspect.count', { n: draft[part] + 1, total: SUSPECT_PARTS[part] })}
                  </span>
                </p>
                <Button type="button" variant="outline" size="icon" className="size-11" disabled={disabled} aria-label={t('suspect.next', { part: name })} onClick={() => turn(part, 1)}>
                  <ChevronRight aria-hidden />
                </Button>
              </div>
            )
          })}
          <Button type="button" className="mt-1 min-h-11" disabled={disabled || saved} onClick={() => onChange(suspectToken(draft))}>
            {t(saved ? 'suspect.saved' : 'suspect.save')}
          </Button>
        </div>
      </div>
    </section>
  )
}
