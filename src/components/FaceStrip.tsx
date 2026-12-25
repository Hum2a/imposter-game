import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Avatar } from '@/components/Avatar'
import type { Player } from '@/types/game'

/** Everybody at the table in one row, with a tick once their clue is in. */
export function FaceStrip({ players, done }: { players: Player[]; done: Record<string, boolean> }) {
  const { t } = useTranslation()
  return (
    <ul aria-label={t('faces.label')} className="flex flex-wrap justify-center gap-3">
      {players.map((p) => (
        <li key={p.id} className="relative">
          <Avatar user={{ id: p.id, name: p.name, avatar: p.avatar }} size={36} glide className={p.awayUntil ? 'opacity-40' : undefined} />
          {done[p.id] ? (
            <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground motion-safe:animate-in motion-safe:zoom-in-0">
              <Check className="size-3.5" aria-hidden />
            </span>
          ) : null}
          <span className="sr-only">{t(done[p.id] ? 'faces.done' : 'faces.writing', { name: p.name })}</span>
        </li>
      ))}
    </ul>
  )
}
