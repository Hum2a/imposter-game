import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Label } from '@/components/ui/label'
import { getUiTheme, isUiThemeId, setUiTheme, THEMES, type UiThemeId } from '@/lib/theme'

const GROUPS = [
  ['classic', 'groupClassic'],
  ['contrast', 'groupContrast'],
  ['tables', 'groupTables'],
  ['darkStyles', 'groupDarkStyles'],
  ['lightStyles', 'groupLightStyles'],
] as const

export function ThemeToggle() {
  const { t } = useTranslation()
  const [theme, setTheme] = useState<UiThemeId>(() => getUiTheme())

  return (
    <div className="flex min-w-0 max-w-full items-center gap-2">
      <Label htmlFor="app-ui-theme" className="sr-only">
        {t('theme.label')}
      </Label>
      <select
        id="app-ui-theme"
        className="h-9 min-w-0 max-w-[10.5rem] shrink rounded-md border border-input bg-background px-2 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:max-w-[14rem] dark:bg-input/30"
        value={theme}
        onChange={(e) => {
          const v = e.target.value
          if (!isUiThemeId(v)) return
          setUiTheme(v)
          setTheme(v)
        }}
        aria-label={t('theme.label')}
      >
        {GROUPS.map(([group, label]) => (
          <optgroup key={group} label={t(`theme.${label}`)}>
            {THEMES.filter((o) => o.group === group).map((o) => (
              <option key={o.id} value={o.id}>
                {t(`theme.${o.label}`)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}
