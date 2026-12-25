import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '@/components/ConfirmModal'
import { ReportButton } from '@/components/ReportTable'
import { QrCode } from '@/components/InviteQr'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { seatLink } from '@/lib/seat-link'
import type { ClientMessage, GameState, SeatCode } from '@/types/game'

type Action = 'TRANSFER_HOST' | 'KICK_PLAYER' | 'BAN_PLAYER'

type TableMenuProps = {
  gameState: GameState
  myId: string
  send: (msg: ClientMessage) => void
  /** Web rooms only: the code friends join with. */
  roomCode: string | null
  seatCode: SeatCode | null
  /** The rest of the top bar; the button sits in front of it. */
  children: ReactNode
}

/** The top bar, with a menu open in every phase: host tools, what hosts have done, and moving to another device. */
export function TableMenu({ gameState, myId, send, roomCode, seatCode, children }: TableMenuProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const [ask, setAsk] = useState<{ action: Action; id: string; name: string } | null>(null)
  const isHost = gameState.hostId === myId
  const others = Object.values(gameState.players).filter((p) => p.id !== myId && !p.isBot)
  const log = [...(gameState.modLog ?? [])].reverse()
  const canReport = Boolean(gameState.publicTable) && others.length > 0
  const hasMenu = roomCode !== null || isHost || log.length > 0 || canReport

  return (
    <div className="border-b border-border/60 px-4 sm:px-6 lg:px-10 xl:px-12 2xl:px-16">
      <div className="flex w-full flex-wrap items-center justify-end gap-x-3">
        {hasMenu ? (
          <Button
            ref={opener}
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {t('table.menu')}
          </Button>
        ) : null}
        {children}
      </div>
      {open && hasMenu ? (
        <section
          aria-label={t('table.menu')}
          className="grid gap-6 py-3 md:grid-cols-2"
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return
            setOpen(false)
            opener.current?.focus()
          }}
        >
          {isHost ? (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold">{t('table.manage')}</h2>
              {others.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('table.nobody')}</p>
              ) : null}
              <ul className="space-y-3">
                {others.map((p) => (
                  <li key={p.id} className="space-y-1.5" aria-label={p.name}>
                    <p className="flex items-center gap-2 text-sm font-medium">
                      <span className="truncate">{p.name}</span>
                      {p.muted ? <Badge variant="outline">{t('table.muted')}</Badge> : null}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-11"
                        onClick={() => send({ type: 'MUTE_PLAYER', targetId: p.id })}
                      >
                        {t(p.muted ? 'table.unmute' : 'table.mute')}
                      </Button>
                      {(['TRANSFER_HOST', 'KICK_PLAYER', 'BAN_PLAYER'] as const).map((action) => (
                        <Button
                          key={action}
                          type="button"
                          size="sm"
                          variant="outline"
                          className={
                            action === 'TRANSFER_HOST'
                              ? 'min-h-11'
                              : 'min-h-11 text-destructive hover:text-destructive'
                          }
                          onClick={() => setAsk({ action, id: p.id, name: p.name })}
                        >
                          {t(`table.${action}`)}
                        </Button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {canReport ? (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold">{t('table.reportHeading')}</h2>
              <ul className="space-y-1">
                {others.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
                    <span className="min-w-0 truncate">{p.name}</span>
                    <ReportButton
                      name={p.name}
                      title={t('table.reportTitle', { name: p.name })}
                      body={t('table.reportBody')}
                      send={async (reason) => {
                        send({ type: 'REPORT_PLAYER', targetId: p.id, reason })
                        return true
                      }}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {roomCode ? <MoveSeat roomCode={roomCode} seatCode={seatCode} send={send} /> : null}
          {log.length > 0 ? (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold">{t('table.log')}</h2>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {log.map((e) => (
                  <li key={e.id}>{t(`table.log_${e.kind}`, { by: e.by, name: e.name })}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {gameState.trace ? (
            <p className="text-sm text-muted-foreground md:col-span-2">{t('table.trace', { code: gameState.trace })}</p>
          ) : null}
        </section>
      ) : null}
      <ConfirmModal
        open={ask !== null}
        onOpenChange={(next) => {
          if (!next) setAsk(null)
        }}
        title={ask ? t(`table.${ask.action}_title`, { name: ask.name }) : ''}
        description={ask ? t(`table.${ask.action}_body`, { name: ask.name }) : ''}
        confirmLabel={ask ? t(`table.${ask.action}`) : ''}
        cancelLabel={t('common.cancel')}
        variant={ask?.action === 'TRANSFER_HOST' ? 'default' : 'destructive'}
        onConfirm={() => {
          if (ask) send({ type: ask.action, targetId: ask.id })
        }}
      />
    </div>
  )
}

function MoveSeat({
  roomCode,
  seatCode,
  send,
}: Pick<TableMenuProps, 'seatCode' | 'send'> & { roomCode: string }) {
  const { t } = useTranslation()
  const [expired, setExpired] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!seatCode) return
    const id = window.setTimeout(
      () => setExpired(seatCode.code),
      Math.max(0, seatCode.expiresAt - Date.now())
    )
    return () => window.clearTimeout(id)
  }, [seatCode])

  const link = seatCode && expired !== seatCode.code ? seatLink(roomCode, seatCode.code) : null
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold">{t('table.move')}</h2>
      <p className="text-sm text-muted-foreground">{t('table.moveHelp')}</p>
      {link ? (
        <>
          <div className="max-w-56">
            <QrCode text={link} label={t('table.moveQr')} />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11"
            onClick={() => {
              navigator.clipboard.writeText(link).then(
                () => setCopied(true),
                () => setCopied(false)
              )
            }}
          >
            {t(copied ? 'lobby.copied' : 'lobby.copyLink')}
          </Button>
        </>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11"
          onClick={() => {
            setCopied(false)
            send({ type: 'GET_SEAT_CODE' })
          }}
        >
          {t('table.moveStart')}
        </Button>
      )}
    </div>
  )
}
