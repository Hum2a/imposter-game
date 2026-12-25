import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { canBuzz } from '@/lib/haptics'
import { BUZZ_LEVELS, setSoundSettings, useSoundSettings } from '@/lib/sound-settings'

import { cue } from './engine'

export function SoundControls() {
  const { t } = useTranslation()
  const { on, music, effects, buzz } = useSoundSettings()
  const Icon = on ? Volume2 : VolumeX

  return (
    <div className="flex items-center">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="min-h-11 gap-2 text-muted-foreground hover:text-foreground"
        aria-pressed={on}
        onClick={() => setSoundSettings({ on: !on })}
      >
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="text-xs font-medium">{t('sfx.soundLabel')}</span>
      </Button>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 text-muted-foreground hover:text-foreground"
            aria-label={t('sfx.settings')}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            aria-label={t('sfx.settings')}
            align="end"
            sideOffset={6}
            collisionPadding={12}
            className="z-50 flex w-72 max-w-[calc(100vw-1.5rem)] flex-col gap-4 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-[0_4px_0_var(--card-edge)]"
          >
            <Volume
              label={t('sfx.music')}
              value={music}
              onChange={(v) => setSoundSettings({ music: v, on: v > 0 || on })}
            />
            <Volume
              label={t('sfx.effects')}
              value={effects}
              onChange={(v) => setSoundSettings({ effects: v, on: v > 0 || on })}
              onDone={() => cue('flip')}
            />
            {canBuzz() ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="pb-2 text-sm font-medium">{t('sfx.buzz')}</legend>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                  {BUZZ_LEVELS.map((level) => (
                    <label
                      key={level}
                      className="grid min-h-11 cursor-pointer place-items-center rounded-md text-sm has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
                    >
                      <input
                        type="radio"
                        name="buzz"
                        className="sr-only"
                        checked={buzz === level}
                        onChange={() => {
                          setSoundSettings({ buzz: level })
                          cue('vote')
                        }}
                      />
                      {t(`sfx.buzz_${level}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}

type VolumeProps = { label: string; value: number; onChange: (v: number) => void; onDone?: () => void }

function Volume({ label, value, onChange, onDone }: VolumeProps) {
  const id = useId()
  const percent = Math.round(value * 100)
  return (
    <div>
      <div className="flex justify-between text-sm">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <span aria-hidden className="font-mono tabular-nums text-muted-foreground">
          {percent}%
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        aria-valuetext={`${percent}%`}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={onDone}
        onKeyUp={onDone}
        className="h-11 w-full cursor-pointer accent-primary"
      />
    </div>
  )
}
