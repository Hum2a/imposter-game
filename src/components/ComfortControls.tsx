import { ALargeSmall } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { FONTS, MOTIONS, setComfort, TEXT_SIZES, useCalmedForDevice, useComfort, useMotionLevel } from '@/lib/comfort'
import { cn } from '@/lib/utils'

/** How the game reads and moves on this device. */
export function ComfortControls() {
  const { t } = useTranslation()
  const { text, spacing, font } = useComfort()
  const motion = useMotionLevel()
  const calmed = useCalmedForDevice()
  const spacingId = useId()

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button type="button" variant="ghost" size="sm" className="min-h-11 gap-2 text-muted-foreground hover:text-foreground">
          <ALargeSmall className="size-5" aria-hidden />
          <span className="text-xs font-medium">{t('comfort.open')}</span>
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label={t('comfort.title')}
          align="end"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 flex max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-4 overflow-y-auto rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-[0_4px_0_var(--card-edge)]"
        >
          <Choice
            legend={t('comfort.text')}
            options={TEXT_SIZES}
            value={text}
            onChange={(v) => setComfort({ text: v })}
            label={(v) => `${v}%`}
            className="grid-cols-[repeat(auto-fit,minmax(3.5rem,1fr))]"
          />
          <Choice
            legend={t('comfort.font')}
            options={FONTS}
            value={font}
            onChange={(v) => setComfort({ font: v })}
            label={(v) => t(`comfort.font_${v}`)}
          />
          <div className="flex min-h-11 items-center justify-between gap-3">
            <label htmlFor={spacingId} className="text-sm font-medium">
              {t('comfort.spacing')}
            </label>
            <Switch id={spacingId} checked={spacing} onCheckedChange={(v) => setComfort({ spacing: v })} />
          </div>
          <Choice
            legend={t('comfort.motion')}
            options={MOTIONS}
            value={motion}
            onChange={(v) => setComfort({ motion: v })}
            label={(v) => t(`comfort.motion_${v}`)}
            help={calmed ? t('comfort.calmed') : t(`comfort.motionHelp_${motion}`)}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

type ChoiceProps<T extends string | number> = {
  legend: string
  options: readonly T[]
  value: T
  onChange: (v: T) => void
  label: (v: T) => string
  help?: string
  className?: string
}

function Choice<T extends string | number>({ legend, options, value, onChange, label, help, className }: ChoiceProps<T>) {
  const name = useId()
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className="pb-2 text-sm font-medium">{legend}</legend>
      <div className={cn('grid gap-1 rounded-lg bg-muted p-1', className ?? 'grid-cols-[repeat(auto-fit,minmax(5rem,1fr))]')}>
        {options.map((option) => (
          <label
            key={option}
            className="grid min-h-11 min-w-0 cursor-pointer place-items-center rounded-md px-1 text-center text-sm leading-tight has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {label(option)}
          </label>
        ))}
      </div>
      {help ? <p className="pt-2 text-sm text-muted-foreground">{help}</p> : null}
    </fieldset>
  )
}
