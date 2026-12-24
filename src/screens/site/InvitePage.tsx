import { useEffect, useState, type FormEvent } from 'react'
import { useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import DecryptedText from '@/components/DecryptedText'
import SpotlightCard from '@/components/SpotlightCard'
import StarBorder from '@/components/StarBorder'
import { BorderBeam } from '@/components/ui/border-beam'
import { GameAtmosphere } from '@/components/fun/GameAtmosphere'
import { RecentTables } from '@/components/RecentTables'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { lobbyCodeFromPath, normalizeLobbyCode, playPath } from '@/lib/party-room'
import { fetchRoomPreview, type RoomPreview } from '@/lib/room-preview'

const CARD =
  'relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-border bg-card p-6'

/** `/play/CODE`: who is at the table, before you sit down. */
export function InvitePage() {
  const { t } = useTranslation()
  const [code] = useState(() => lobbyCodeFromPath(window.location.pathname))

  useEffect(() => {
    document.title = `${t('join.title')} · Imposter`
  }, [t])

  return (
    <GameAtmosphere>
      <main className="relative z-10 mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-8 px-4 py-10">
        <a href="/" className="self-start">
          <img src="/logo.svg" alt="Imposter" width={600} height={300} className="h-auto w-40" />
        </a>
        {code ? <TableInvite code={code} /> : <BadCode />}
        <RecentTables />
      </main>
    </GameAtmosphere>
  )
}

function TableInvite({ code }: { code: string }) {
  const { t } = useTranslation()
  const still = useReducedMotion()
  const [room, setRoom] = useState<RoomPreview | null>(null)

  useEffect(() => {
    let gone = false
    void fetchRoomPreview(code).then((r) => {
      if (!gone) setRoom(r)
    })
    return () => {
      gone = true
    }
  }, [code])

  const line = () => {
    if (!room) return t('join.checking')
    if (room.status !== 'open') return t(`join.${room.status}`)
    if (room.players === undefined) return t('join.open')
    const count = t('join.players', { count: room.players })
    return `${count} ${t(room.playing ? 'join.playing' : 'join.lobby')}`
  }

  return (
    <SpotlightCard className={CARD}>
      <h1 className="!m-0 !text-4xl !tracking-tight [overflow-wrap:anywhere]">
        {room?.status === 'open' && room.host
          ? t('join.hostTable', { name: room.host })
          : t('join.title')}
      </h1>
      <p className="font-mono text-xl font-semibold tracking-wider">
        <DecryptedText text={code} animateOn="view" />
      </p>
      <p role="status" className="text-base text-muted-foreground">
        {line()}
      </p>
      <StarBorder
        as="a"
        href={playPath(code)}
        thickness={2}
        className="inline-flex min-h-12 items-center justify-center px-6 text-base font-semibold"
      >
        {t(room?.status === 'empty' ? 'join.openTable' : 'join.join')}
      </StarBorder>
      {room?.status === 'open' && !still ? <BorderBeam /> : null}
    </SpotlightCard>
  )
}

function BadCode() {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const code = normalizeLobbyCode(text)
    if (code) window.location.assign(`/play/${code}`)
    else setBad(true)
  }
  return (
    <SpotlightCard className={CARD}>
      <h1 className="!m-0 !text-4xl !tracking-tight">{t('join.badTitle')}</h1>
      <p className="text-muted-foreground">{t('join.badBody')}</p>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <Label htmlFor="join-code">{t('join.codeLabel')}</Label>
        <div className="flex gap-2">
          <Input
            id="join-code"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            className="h-11"
            aria-invalid={bad}
            aria-describedby="join-code-error"
          />
          <Button type="submit" className="min-h-11">
            {t('join.go')}
          </Button>
        </div>
        <p id="join-code-error" role="status" className="text-sm text-destructive">
          {bad ? t('join.codeRule') : ''}
        </p>
      </form>
      <a className="inline-block text-sm font-medium text-primary underline underline-offset-4" href="/play">
        {t('join.newTable')}
      </a>
    </SpotlightCard>
  )
}
