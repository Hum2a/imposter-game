import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { checkPastedPairs, isSkipped } from '@/lib/paste-word-pairs'

const SHOWN = 5

/** Live check of the paste box: what is ready, and which lines need a look. */
export function PairCheck({ text }: { text: string }) {
  const { t } = useTranslation()
  const { pairs, reports } = useMemo(() => checkPastedPairs(text), [text])
  if (pairs.length === 0 && reports.length === 0) return null
  return (
    <div role="status" className="space-y-1 text-sm">
      <p className="text-muted-foreground">{t('pairCheck.ready', { count: pairs.length })}</p>
      {reports.length > 0 ? (
        <ul className="space-y-0.5">
          {reports.slice(0, SHOWN).map((r) => (
            <li
              key={r.line}
              className={
                isSkipped(r.issue) ? 'text-destructive' : 'text-amber-700 dark:text-amber-400'
              }
            >
              {t('pairCheck.line', { line: r.line, text: r.text })} {t(`pairCheck.${r.issue}`)}
              {isSkipped(r.issue) ? ` ${t('pairCheck.skipped')}` : ''}
            </li>
          ))}
          {reports.length > SHOWN ? (
            <li className="text-muted-foreground">
              {t('pairCheck.more', { count: reports.length - SHOWN })}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  )
}
