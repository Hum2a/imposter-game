import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import FuzzyText from '@/components/FuzzyText'
import LetterGlitch from '@/components/LetterGlitch'
import StarBorder from '@/components/StarBorder'

export function NotFoundPage() {
  const { t } = useTranslation()
  useEffect(() => {
    document.title = `${t('site.notFoundTitle')} · Imposter`
  }, [t])

  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center gap-4 overflow-hidden px-6 text-center">
      <LetterGlitch className="pointer-events-none absolute inset-0 opacity-40" aria-hidden />
      <div className="relative z-10 flex flex-col items-center gap-4">
        <FuzzyText fontSize={72} color="currentColor" className="text-stamp">404</FuzzyText>
        <h1 className="text-3xl font-semibold">{t('site.notFoundTitle')}</h1>
        <p className="max-w-md text-sm text-muted-foreground">{t('site.notFoundBody')}</p>
        <StarBorder as="a" href="/" className="inline-flex min-h-11 items-center px-5 text-sm font-semibold">
          {t('site.notFoundHome')}
        </StarBorder>
      </div>
    </div>
  )
}
