import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { playPath } from '@/lib/party-room'
import { clearRecentRooms, readRecentRooms } from '@/lib/recent-rooms'
import { fetchRoomPreview } from '@/lib/room-preview'

/** Lobbies played in on this device. Rejoining checks that somebody is still there. */
export function RecentTables({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const [rooms, setRooms] = useState(readRecentRooms)
  const [checking, setChecking] = useState<string | null>(null)
  const [problem, setProblem] = useState<{ code: string; status: 'empty' | 'unknown' } | null>(null)
  if (rooms.length === 0) return null

  const rejoin = async (code: string) => {
    setProblem(null)
    setChecking(code)
    const { status } = await fetchRoomPreview(code)
    setChecking(null)
    if (status === 'open') window.location.assign(playPath(code))
    else setProblem({ code, status })
  }

  return (
    <section aria-labelledby="recent-tables" className={className}>
      <h2 id="recent-tables" className="text-lg font-semibold">
        {t('recent.title')}
      </h2>
      <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
        {rooms.map((r) => (
          <li key={r.code} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <span className="font-mono font-semibold tracking-wider">{r.code}</span>
            <span className="text-sm text-muted-foreground">
              {new Date(r.at).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })}
            </span>
            <Button
              type="button"
              variant="outline"
              className="ml-auto min-h-11"
              aria-label={t('recent.rejoinAria', { code: r.code })}
              disabled={checking !== null}
              onClick={() => void rejoin(r.code)}
            >
              {t(checking === r.code ? 'recent.checking' : 'recent.rejoin')}
            </Button>
          </li>
        ))}
      </ul>
      <div role="status" className="text-sm">
        {problem ? (
          <p className="mt-2">
            {t(`recent.${problem.status}`, { code: problem.code })}{' '}
            <a
              className="font-medium text-primary underline underline-offset-4"
              href={playPath(problem.code)}
            >
              {t('recent.openAnyway')}
            </a>
          </p>
        ) : null}
      </div>
      <Button
        type="button"
        variant="ghost"
        className="mt-1 min-h-11 px-2"
        onClick={() => {
          clearRecentRooms()
          setRooms([])
        }}
      >
        {t('recent.clear')}
      </Button>
    </section>
  )
}
