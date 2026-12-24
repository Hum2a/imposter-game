import { useTranslation } from 'react-i18next'
import type { ClueMutator } from '../types/game'

/** This clue round's extra rule, if there is one. */
export function ClueMutatorRule({ mutator }: { mutator?: ClueMutator | null }) {
  const { t } = useTranslation()
  if (!mutator) return null
  const value =
    mutator.kind === 'emoji'
      ? ''
      : mutator.kind === 'rhyme'
        ? mutator.value
        : mutator.value.toUpperCase()
  return (
    <p className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-center font-semibold text-foreground">
      {t(`mutator.${mutator.kind}`, { value })}
    </p>
  )
}
