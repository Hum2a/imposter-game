import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { setLanguage } from '@/i18n/config'
import { asLanguage, LANGUAGES } from '@/i18n/languages'

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation()

  return (
    <span className="flex max-w-full items-center gap-1">
      <Languages className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <select
        id="app-language"
        className="h-9 min-w-0 rounded-md border border-input bg-background px-2 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
        value={asLanguage(i18n.language) ?? 'en'}
        onChange={(e) => void setLanguage(asLanguage(e.target.value) ?? 'en')}
        aria-label={t('lang.label')}
      >
        {LANGUAGES.map((l) => (
          <option key={l} value={l} lang={l}>
            {t(`lang.${l}`)}
          </option>
        ))}
      </select>
    </span>
  )
}
