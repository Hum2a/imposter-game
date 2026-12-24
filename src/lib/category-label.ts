import type { TFunction } from 'i18next'

import type { Category } from '@/types/game'

/** What the imposter was told, in the viewer's language where we can. */
export function categoryLabel(category: Category | null | undefined, t: TFunction): string {
  if (!category) return ''
  if ('text' in category) return category.text
  return t(`categories.${category.id}`, { defaultValue: category.id })
}
