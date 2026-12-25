import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '../components/Avatar'
import { GameScreen } from '../components/layout/GameScreen'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { packInSeason, WORD_PACK_OPTIONS } from '../data/word-pack-options'
import Magnet from '@/components/Magnet'
import { Crown, UserPlus } from 'lucide-react'
import StarBorder from '@/components/StarBorder'
import { wordPackHint, wordPackLabel } from '@/lib/word-pack-i18n'
import { buildWebInviteUrl, displayInviteCodeFromPartyRoomId } from '../lib/party-room'
import { ConfirmModal } from '@/components/ConfirmModal'
import { pairIssue, parseAllPastedPairs, parseFirstPastedPair } from '../lib/paste-word-pairs'
import { isSupabaseConfigured } from '../lib/supabase-client'
import { DiscordInvite } from '../components/DiscordInvite'
import { ReactionTray } from '@/components/ReactionTray'
import { PublicTableSwitch } from '@/components/PublicTableSwitch'
import { useStill } from '@/lib/comfort'
import { useIsOff } from '@/lib/flags'
import { SPRING } from '@/lib/motion'
import { InviteQr } from '../components/InviteQr'
import { LobbySection } from '../components/LobbySection'
import { ConnectionBadge } from '../components/Connection'
import { SeatedTable } from '@/components/SeatedTable'
import { TableTalk } from '@/components/TableTalk'
import { emptySeats } from '@/lib/table-talk'
import { RULE_SWITCHES } from '../lib/rules'
import { ReadyCheck } from '../components/ReadyCheck'
import { TutorialRound } from '../components/TutorialRound'
import { PairCheck } from '../components/PairCheck'
import { canShare, shareInvite } from '../lib/share-invite'
import { cn } from '@/lib/utils'
import type { GameSettings, ClientMessage, GameState, Player } from '../types/game'
import { TWO_IMPOSTER_MIN_PLAYERS } from '../types/game'
import { categoryLabel } from '../lib/category-label'
import { Standings } from '../components/Standings'
import { DISCUSSION_SECONDS, MATCH_TARGETS, WORD_LEVELS, SERIES_ROUNDS, PRESETS, PRESET_IDS, presetFor } from '../data/presets'
import { loadHostRules, saveHostRules } from '../lib/host-rules'

// Only the website has these, so Discord players never download them.
const SavedWordListsPanel = lazy(() => import('@/components/SavedWordListsPanel').then((m) => ({ default: m.SavedWordListsPanel })))
const SharedPacksPanel = lazy(() => import('@/components/SharedPacksPanel').then((m) => ({ default: m.SharedPacksPanel })))
const FriendsPanel = lazy(() => import('@/components/FriendsPanel').then((m) => ({ default: m.FriendsPanel })))

/** Must match `MAX_BOTS` in server/src/bots.ts. */
const MAX_BOTS = 5

type LobbyProps = {
  gameState: GameState
  send: (msg: ClientMessage) => void
  isHost: boolean
  partyRoomId: string
  webMode?: boolean
  isDiscordActivity?: boolean
  onJoinWebLobby?: (code: string) => void
  onCreateWebLobby?: (customCode?: string) => void
  joinLobbyError?: string | null
  onDismissJoinLobbyError?: () => void
  discordLobbySuffix?: string
  onDiscordLobbySuffixChange?: (value: string) => void
  /** Discord servers only: opens Discord's invite window. */
  onDiscordInvite?: () => Promise<unknown>
  partyErrorCode?: string | null
  onDismissPartyError?: () => void
  /** Web + Supabase cloud profile: save/load word lists to the user account */
  savedWordListsEnabled?: boolean
  /** Friends MVP: web mode with Supabase configured. */
  friendsEnabled?: boolean
  identityMode?: string
  myUserId?: string
  myAvatar?: string
}

export default function Lobby({
  gameState,
  send,
  isHost,
  partyRoomId,
  webMode,
  isDiscordActivity,
  onJoinWebLobby,
  onCreateWebLobby,
  joinLobbyError,
  onDismissJoinLobbyError,
  discordLobbySuffix = '',
  onDiscordLobbySuffixChange,
  onDiscordInvite,
  partyErrorCode,
  onDismissPartyError,
  savedWordListsEnabled = false,
  friendsEnabled = false,
  identityMode = 'guest',
  myUserId = '',
  myAvatar = '',
}: LobbyProps) {
  const { t } = useTranslation()
  const friendsOff = useIsOff('friends')
  const tablesOff = useIsOff('public_tables')
  const players = Object.values(gameState.players)
  const still = useStill()
  const [joinInput, setJoinInput] = useState('')
  const [customCreateCode, setCustomCreateCode] = useState('')
  const [copied, setCopied] = useState<'link' | 'code' | null>(null)
  const [discordInviteFailed, setDiscordInviteFailed] = useState(false)
  const [crewWord, setCrewWord] = useState('')
  const [imposterWord, setImposterWord] = useState('')
  const [category, setCategory] = useState('')
  const [pasteText, setPasteText] = useState('')
  const [pasteHint, setPasteHint] = useState<string | null>(null)
  const [savedListsVersion, setSavedListsVersion] = useState(0)
  const [newLobbyModalOpen, setNewLobbyModalOpen] = useState(false)
  const [practising, setPractising] = useState(false)
  // A shared pack link opens the section it lands in.
  const [openWords] = useState(() => new URLSearchParams(window.location.search).has('pack'))
  /** Avoid clobbering host edits on unrelated broadcasts; sync when server preview changes. */
  const lastServerNextWordsKey = useRef<string | null>(null)
  const me = gameState.players[myUserId]
  // The host is ready when they press Start.
  const waitingOn = players.filter((p) => !p.isBot && !p.ready && p.id !== gameState.hostId)
  const [startAnywayOpen, setStartAnywayOpen] = useState(false)
  const botCount = Object.values(gameState.players).filter((p) => p.isBot).length
  const preset = presetFor(gameState.gameSettings)

  const seasonPack = packInSeason()

  const changeRules = (patch: Partial<GameSettings>) => {
    onDismissPartyError?.()
    saveHostRules({ ...gameState.gameSettings, ...patch })
    send({ type: 'SET_GAME_SETTINGS', ...patch })
  }

  // A host opening a fresh room gets the rules they last played with.
  const freshRoom =
    isHost &&
    Object.keys(gameState.players).length === 1 &&
    gameState.stats.roundsCompleted === 0 &&
    preset === 'classic'
  const rulesRestored = useRef(false)
  useEffect(() => {
    if (rulesRestored.current || !isHost) return
    rulesRestored.current = true
    const saved = freshRoom ? loadHostRules() : null
    if (saved && presetFor(saved) !== 'classic') send({ type: 'SET_GAME_SETTINGS', ...saved })
  }, [isHost, freshRoom, send])

  useEffect(() => {
    if (!isHost) return
    const nw = gameState.nextRoundWords
    if (nw) {
      const cat = categoryLabel(nw.category, t)
      const key = `${nw.word}\n${nw.imposterWord}\n${cat}`
      if (lastServerNextWordsKey.current !== key) {
        lastServerNextWordsKey.current = key
        const crew = nw.word
        const imp = nw.imposterWord
        queueMicrotask(() => {
          setCrewWord(crew)
          setImposterWord(imp)
          setCategory(cat)
        })
      }
    } else if (!gameState.hasCustomNextRound) {
      lastServerNextWordsKey.current = null
      queueMicrotask(() => {
        setCrewWord('')
        setImposterWord('')
        setCategory('')
      })
    }
  }, [isHost, gameState.nextRoundWords, gameState.hasCustomNextRound, t])

  const webShareCode = partyRoomId.startsWith('lobby-')
    ? displayInviteCodeFromPartyRoomId(partyRoomId)
    : null
  const inviteUrl = webShareCode ? buildWebInviteUrl(webShareCode) : ''
  const discordExtraCode = displayInviteCodeFromPartyRoomId(partyRoomId)
  const lobbyPartyErr = (() => {
    switch (partyErrorCode) {
      case 'INVALID_NEXT_WORDS':
        return t('lobby.invalidWords')
      case 'WORDS_PROFANITY':
        return t('lobby.profanity')
      case 'INVALID_WORD_PACK':
        return t('lobby.invalidPack')
      case 'EMPTY_WORD_PACK':
        return t('lobby.emptyPack')
      default:
        return null
    }
  })()

  const copyText = useCallback(async (label: 'link' | 'code', text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(label)
      window.setTimeout(() => setCopied(null), 2000)
    } catch {
      setCopied(null)
    }
  }, [])

  // Stays in the room, so the real round takes over when the host starts it.
  if (practising) {
    return (
      <GameScreen>
        <TutorialRound onExit={() => setPractising(false)} exitLabel={t('tutorial.backToLobby')} />
      </GameScreen>
    )
  }

  const seated = players.filter((p) => !p.isSpectator)
  const watching = players.filter((p) => p.isSpectator)
  const shareLink = async () => {
    const count = players.filter((p) => !p.isBot).length
    const text = t('invite.shareText', { code: webShareCode, count })
    if (webShareCode && (await shareInvite(text, buildWebInviteUrl(webShareCode, 'share'))) === 'failed') void copyText('link', inviteUrl)
  }
  const inviteSomebody = onDiscordInvite
    ? () => {
        setDiscordInviteFailed(false)
        onDiscordInvite().catch(() => setDiscordInviteFailed(true))
      }
    : webMode && webShareCode
      ? () => void shareLink()
      : null
  // One chair does the inviting; the others are only there to look empty.
  const emptyChairs = Array.from({ length: emptySeats(seated.length) }, (_, i) => ({
    id: `empty-${i}`,
    empty: true,
    className: i > 0 || !inviteSomebody ? 'hidden @3xl:flex @3xl:min-h-24' : '@3xl:min-h-24 !p-0',
    content:
      i === 0 && inviteSomebody ? (
        <button
          type="button"
          className="flex min-h-16 w-full flex-1 items-center justify-center gap-2 rounded-md px-3 @3xl:flex-col @3xl:gap-1 py-3 font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring"
          onClick={inviteSomebody}
        >
          <UserPlus aria-hidden className="size-5 shrink-0" />
          {copied === 'link' ? t('lobby.copied') : t('seats.invite')}
        </button>
      ) : null,
  }))

  const playerSeat = (p: Player, i = 0) => (
    <>
      <span className={cn('idle-sway lively shrink-0', p.awayUntil && 'opacity-40')} style={{ '--late': `${i * -1.7}s` } as CSSProperties}>
        {/* Getting ready is a hop out of the chair. */}
        <span key={String(p.ready)} className={cn('block', p.ready && 'hop')}>
          <Avatar user={{ id: p.id, name: p.name, avatar: p.avatar }} size={36} glide />
        </span>
      </span>
      <span className="min-w-0 max-w-full truncate font-medium text-foreground">{p.name}</span>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-1 @3xl:group-data-[ring]/table:ml-0 @3xl:group-data-[ring]/table:justify-center">
        <ConnectionBadge player={p} />
        {p.isSpectator ? (
          <Badge variant="outline" className="shrink-0">
            {t('lobby.spectator')}
          </Badge>
        ) : null}
        {p.id === gameState.hostId ? (
          <Badge className="shrink-0 gap-1 bg-primary/15 text-primary">
            {/* The one crown at the table: it flies to the next host. */}
            <motion.span layoutId="host-crown" transition={still ? { duration: 0 } : SPRING.pop} className="inline-flex">
              <Crown className="size-3.5" aria-hidden />
            </motion.span>
            {t('lobby.host')}
          </Badge>
        ) : null}
        {p.muted ? <Badge variant="outline">{t('table.muted')}</Badge> : null}
        {!p.isBot && p.id !== gameState.hostId ? (
          <Badge variant={p.ready ? 'secondary' : 'outline'} className="shrink-0">
            {t(p.ready ? 'ready.badge' : 'ready.notYet')}
          </Badge>
        ) : null}
        {p.isBot && isHost ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            aria-label={t('bots.removeAria', { name: p.name })}
            onClick={() => send({ type: 'REMOVE_BOT', targetId: p.id })}
          >
            {t('bots.remove')}
          </Button>
        ) : null}
      </div>
    </>
  )

  return (
    <Fragment>
    <GameScreen>
      <div className="flex flex-col items-center gap-4 sm:items-start">
        <Magnet padding={24} magnetStrength={2}>
          <img
            src="/logo.svg"
            alt="Imposter"
            className="h-auto w-full max-w-64"
            width={600}
            height={300}
            decoding="async"
          />
        </Magnet>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{t('lobby.badge')}</Badge>
            {isHost ? (
              <Badge className="bg-primary/15 text-primary hover:bg-primary/20">
                {t('lobby.youAreHost')}
              </Badge>
            ) : null}
          </div>
          <CardTitle className="text-2xl">
            {t('lobby.waitingTitle')}
          </CardTitle>
          <CardDescription>{t('lobby.waitingDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {joinLobbyError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>{joinLobbyError}</span>
                {onDismissJoinLobbyError ? (
                  <Button type="button" variant="outline" size="sm" onClick={onDismissJoinLobbyError}>
                    {t('lobby.dismiss')}
                  </Button>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          {lobbyPartyErr ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>{lobbyPartyErr}</span>
                {onDismissPartyError ? (
                  <Button type="button" variant="outline" size="sm" onClick={onDismissPartyError}>
                    {t('lobby.dismiss')}
                  </Button>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          {webMode ? (
            <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('lobby.invite')}
              </p>
              {webShareCode ? (
                <>
                  <p className="text-2xl font-mono font-semibold tracking-wider text-foreground">
                    {webShareCode}
                  </p>
                  <p className="text-sm text-muted-foreground">{t('lobby.friendsBlurb')}</p>
                  <div className="flex flex-wrap gap-2">
                    {canShare() ? (
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-11"
                        onClick={() => void shareLink()}
                      >
                        {t('invite.share')}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="min-h-11"
                      onClick={() => copyText('link', inviteUrl)}
                    >
                      {copied === 'link' ? t('lobby.copied') : t('lobby.copyLink')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      onClick={() => copyText('code', webShareCode)}
                    >
                      {copied === 'code' ? t('lobby.copied') : t('lobby.copyCode')}
                    </Button>
                  </div>
                  <InviteQr url={buildWebInviteUrl(webShareCode, 'qr')} code={webShareCode} />
                  {isHost ? (
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-muted-foreground">
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-primary"
                        checked={gameState.invitePreview !== false}
                        onChange={(e) => send({ type: 'SET_INVITE_PREVIEW', on: e.target.checked })}
                      />
                      {t('join.previewSetting')}
                    </label>
                  ) : null}
                  {tablesOff ? null : <PublicTableSwitch
                    publicTable={gameState.publicTable ?? null}
                    isHost={isHost}
                    code={webShareCode}
                    send={send}
                    blocked={partyErrorCode === 'PUBLIC_BLOCKED'}
                  />}
                </>
              ) : (
                <p className="text-sm text-muted-foreground font-mono break-all">
                  {t('lobby.roomPrefix')} {partyRoomId}
                  <span className="mt-2 block font-sans text-xs">{t('lobby.shareCodeHint')}</span>
                </p>
              )}
              {onJoinWebLobby || onCreateWebLobby ? (
                <LobbySection title={t('lobby.switchRoom')} defaultOpen={Boolean(joinLobbyError)}>
              {onJoinWebLobby ? (
                <form
                  className="flex flex-col gap-2 sm:flex-row sm:items-end"
                  onSubmit={(e) => {
                    e.preventDefault()
                    onDismissJoinLobbyError?.()
                    onJoinWebLobby(joinInput)
                    setJoinInput('')
                  }}
                >
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor="join-lobby-code">{t('lobby.joinAnother')}</Label>
                    <Input
                      id="join-lobby-code"
                      placeholder={t('lobby.joinCodePlaceholder')}
                      autoComplete="off"
                      value={joinInput}
                      onChange={(e) => {
                        setJoinInput(e.target.value)
                        if (joinLobbyError) onDismissJoinLobbyError?.()
                      }}
                    />
                  </div>
                  <Button type="submit" variant="default">
                    {t('lobby.join')}
                  </Button>
                </form>
              ) : null}
              {onCreateWebLobby ? (
                <div className="space-y-3 border-t border-border pt-3">
                  <p className="text-xs text-muted-foreground">{t('lobby.customRoomCodeHelp')}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setNewLobbyModalOpen(true)}
                    >
                      {t('lobby.newRandomLobbyButton')}
                    </Button>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="create-lobby-code">{t('lobby.customRoomCodeLabel')}</Label>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <Input
                        id="create-lobby-code"
                        placeholder={t('lobby.customRoomCodePlaceholder')}
                        autoComplete="off"
                        value={customCreateCode}
                        onChange={(e) => {
                          setCustomCreateCode(e.target.value)
                          if (joinLobbyError) onDismissJoinLobbyError?.()
                        }}
                        className="sm:max-w-xs"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-full shrink-0 sm:w-auto"
                        onClick={() => {
                          onDismissJoinLobbyError?.()
                          onCreateWebLobby(customCreateCode.trim())
                        }}
                      >
                        {t('lobby.createLobbyWithCode')}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
                </LobbySection>
              ) : null}
            </div>
          ) : null}

          {isDiscordActivity && onDiscordLobbySuffixChange ? (
            <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('lobby.discordLobby')}
              </p>
              {onDiscordInvite ? <DiscordInvite onInvite={onDiscordInvite} /> : null}
              <p className="text-sm text-muted-foreground">{t('lobby.discordLobbyHelp')}</p>
              <div className="space-y-1.5 max-w-sm">
                <Label htmlFor="discord-room-code">{t('lobby.discordRoomCode')}</Label>
                <Input
                  id="discord-room-code"
                  placeholder={t('lobby.discordRoomPlaceholder')}
                  autoComplete="off"
                  value={discordLobbySuffix}
                  onChange={(e) => onDiscordLobbySuffixChange(e.target.value)}
                />
              </div>
              {discordExtraCode ? (
                <p className="text-sm">
                  {t('lobby.activeCode')}{' '}
                  <span className="font-mono font-medium">{discordExtraCode}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setPractising(true)}>
              {t('tutorial.open')}
            </Button>
            <p className="text-sm text-muted-foreground">{t('tutorial.openHint')}</p>
          </div>

          {gameState.stats.roundsCompleted > 0 ? (
          <>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('lobby.roomRecord')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">
              {t('lobby.roundsBadge', { count: gameState.stats.roundsCompleted })}
            </Badge>
            <Badge variant="outline">
              {t('lobby.crewWins', { count: gameState.stats.crewWins })}
            </Badge>
            <Badge variant="outline">
              {t('lobby.imposterWins', { count: gameState.stats.imposterWins })}
            </Badge>
            {gameState.stats.steals > 0 ? (
              <Badge variant="outline">{t('lobby.steals', { count: gameState.stats.steals })}</Badge>
            ) : null}
          </div>
          </>
          ) : null}
        </CardContent>
      </Card>

      {gameState.lastMatch?.length ? (
        <Standings title={t('match.lastMatch')} rows={gameState.lastMatch} />
      ) : null}

      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">{t('lobby.playersTitle', { count: players.length })}</CardTitle>
            <CardDescription>{t('lobby.playersDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {players.length === 0 ? (
              <p className="px-6 text-sm text-muted-foreground">{t('lobby.noPlayers')}</p>
            ) : (
              <div className="flex flex-col gap-4 px-4 sm:px-6">
                <SeatedTable
                  label={t('seats.seated')}
                  size="compact"
                  centre={t('seats.centreLobby')}
                  meId={gameState.viewerId ?? ''}
                  seats={[
                    ...seated.map((p, i) => ({
                      id: p.id,
                      content: playerSeat(p, i),
                      className: 'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-75 motion-safe:duration-300',
                    })),
                    ...emptyChairs,
                  ]}
                />
                <p role="status" className="text-center text-sm text-destructive empty:hidden">
                  {discordInviteFailed ? t('invite.discordFailed') : ''}
                </p>
                {seated.length > 1 ? <ReactionTray players={gameState.players} canReact send={send} /> : null}
                <TableTalk />
                {watching.length ? (
                  <ul aria-label={t('seats.watching')} className="flex flex-wrap gap-3">
                    {watching.map((p) => (
                      <li key={p.id} className="flex min-w-0 items-center gap-2 rounded-lg border border-dashed px-3 py-2">
                        {playerSeat(p)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
            {isHost && botCount < MAX_BOTS ? (
              <div className="space-y-2 px-6 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full sm:w-auto"
                  onClick={() => send({ type: 'ADD_BOT' })}
                >
                  {t('bots.add')}
                </Button>
                <p className="text-xs text-muted-foreground">{t('bots.help')}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">{t('lobby.gameSettingsTitle')}</CardTitle>
            <CardDescription>
              {t(isHost ? 'lobby.gameSettingsDesc' : 'lobby.gameSettingsDescGuest')}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6 px-6 pt-0">
          {!isHost ? (
            <div className="w-full space-y-2 text-sm text-muted-foreground">
              {gameState.hasCustomNextRound ? (
                <p>{t('lobby.customWordsHost')}</p>
              ) : (
                <p>
                  {t('lobby.randomPackLabel', {
                    pack: wordPackLabel(gameState.wordPackId, t),
                  })}
                </p>
              )}
              <p className="text-xs font-medium text-foreground">
                {t('presets.active', { name: t(`presets.${preset ?? 'custom'}`) })}
              </p>
              {gameState.gameSettings.matchTarget > 0 ? (
                <p className="text-xs">
                  {t('match.firstTo', { target: gameState.gameSettings.matchTarget })}
                </p>
              ) : null}
              {gameState.gameSettings.seriesRounds > 0 ? (
                <p className="text-xs">
                  {t('match.seriesOf', { rounds: gameState.gameSettings.seriesRounds })}
                </p>
              ) : null}
              {gameState.gameSettings.discussionSeconds > 0 ? (
                <p className="text-xs">
                  {t('discussion.guestHint', {
                    seconds: gameState.gameSettings.discussionSeconds,
                  })}
                </p>
              ) : null}
              {RULE_SWITCHES.filter((key) => gameState.gameSettings[key]).map((key) => (
                <p key={key} className="text-xs">
                  {t(`lobby.${key}GuestHint`)}
                </p>
              ))}
            </div>
          ) : null}
          {isHost ? (
            <div className="w-full space-y-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('presets.title')}
              </p>
              <div role="group" aria-label={t('presets.title')} className="flex flex-wrap gap-2">
                {PRESET_IDS.map((id) => (
                  <Button
                    key={id}
                    type="button"
                    variant={preset === id ? 'default' : 'outline'}
                    className="min-h-11"
                    aria-pressed={preset === id}
                    onClick={() => changeRules(PRESETS[id])}
                  >
                    {t(`presets.${id}`)}
                  </Button>
                ))}
                {preset === null ? (
                  <Badge variant="secondary" className="self-center">
                    {t('presets.custom')}
                  </Badge>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground" role="status">
                {t(`presets.${preset ?? 'custom'}Desc`)}
              </p>
            </div>
          ) : null}
          {isHost ? (
            <>
              <StarBorder
                as="button"
                type="button"
                className="min-h-11 w-full px-6 text-sm font-semibold sm:w-auto"
                disabled={players.length === 0}
                onClick={() => {
                  if (waitingOn.length > 0) setStartAnywayOpen(true)
                  else send({ type: 'START_GAME' })
                }}
              >
                {t('lobby.startGame')}
              </StarBorder>
              {players.length - botCount > 1 ? (
                <p role="status" className="text-center text-sm text-foreground sm:text-left">
                  {waitingOn.length === 0
                    ? t('ready.all')
                    : t('ready.count', {
                        ready: players.length - botCount - waitingOn.length,
                        total: players.length - botCount,
                      })}
                </p>
              ) : null}
              <p className="text-center text-xs text-muted-foreground sm:text-left">
                {t('lobby.startGameHint')}
              </p>
              {players.length > 0 && players.length < 3 ? (
                <p className="text-center text-xs text-muted-foreground sm:text-left" role="note">
                  {t('lobby.smallTableHint')}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <ReadyCheck ready={me?.ready === true} send={send} />
              <p className="w-full text-center text-sm text-muted-foreground sm:text-left">
                {t('lobby.onlyHost')}
              </p>
            </>
          )}
          {isHost ? (
            <LobbySection
              title={t('lobby.wordPackSection')}
              hint={
                gameState.hasCustomNextRound
                  ? t('lobby.wordsOwn')
                  : wordPackLabel(gameState.wordPackId, t)
              }
              defaultOpen={openWords}
            >
              <p className="text-sm text-muted-foreground">{t('lobby.wordPackHelp')}</p>
              {seasonPack && seasonPack.id !== gameState.wordPackId ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2">
                  <p className="text-sm text-foreground">
                    {t('lobby.seasonTitle', { pack: wordPackLabel(seasonPack.id, t) })}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => {
                      onDismissPartyError?.()
                      send({ type: 'SET_WORD_PACK', packId: seasonPack.id })
                    }}
                  >
                    {t('lobby.seasonUse')}
                  </Button>
                </div>
              ) : null}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor="word-pack">{t('lobby.packForRandom')}</Label>
                  <select
                    id="word-pack"
                    className={cn(
                      'h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 py-1 text-base text-foreground shadow-xs transition-[color,box-shadow] outline-none md:text-sm dark:bg-input/30',
                      'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'
                    )}
                    value={
                      WORD_PACK_OPTIONS.some((o) => o.id === gameState.wordPackId)
                        ? gameState.wordPackId
                        : WORD_PACK_OPTIONS[0]!.id
                    }
                    onChange={(e) => {
                      onDismissPartyError?.()
                      send({ type: 'SET_WORD_PACK', packId: e.target.value })
                    }}
                    aria-label={t('lobby.packSelectAria')}
                  >
                    {WORD_PACK_OPTIONS.map((o) => {
                      const label = wordPackLabel(o.id, t)
                      const hint = wordPackHint(o.id, t)
                      return (
                        <option key={o.id} value={o.id}>
                          {hint ? `${label} (${hint})` : label}
                        </option>
                      )
                    })}
                  </select>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-11 w-full shrink-0 sm:w-auto"
                  onClick={() => {
                    onDismissPartyError?.()
                    send({ type: 'ROLL_PACK_PAIR' })
                  }}
                >
                  {t('lobby.randomFromPack')}
                </Button>
              </div>
              <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                <div className="space-y-1.5">
                  <Label htmlFor="word-level">{t('lobby.wordLevel')}</Label>
                  <select
                    id="word-level"
                    className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground sm:w-auto"
                    value={gameState.gameSettings.wordLevel}
                    onChange={(e) =>
                      changeRules({ wordLevel: e.target.value as GameSettings['wordLevel'] })
                    }
                  >
                    {WORD_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {t(`lobby.wordLevel_${level}`)}
                      </option>
                    ))}
                  </select>
                </div>
                {typeof gameState.pairsLeft === 'number' ? (
                  <p className="pb-3 text-sm text-muted-foreground">
                    {gameState.pairsLeft === 0
                      ? t('lobby.pairsNone')
                      : t('lobby.pairsLeft', { count: gameState.pairsLeft })}
                  </p>
                ) : null}
              </div>
              {WORD_PACK_OPTIONS.find((o) => o.id === gameState.wordPackId)?.family ? (
                <p className="text-xs text-muted-foreground">{t('lobby.familyFilter')}</p>
              ) : null}

              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground pt-1">
                {t('lobby.pasteSection')}
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="paste-pairs">{t('lobby.pasteLabel')}</Label>
                <textarea
                  id="paste-pairs"
                  rows={3}
                  placeholder={t('lobby.pastePlaceholder')}
                  className={cn(
                    'w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none md:text-sm dark:bg-input/30',
                    'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
                    'placeholder:text-muted-foreground disabled:opacity-50'
                  )}
                  value={pasteText}
                  onChange={(e) => {
                    setPasteText(e.target.value)
                    if (pasteHint) setPasteHint(null)
                  }}
                  aria-label={t('lobby.pasteAria')}
                />
                <PairCheck text={pasteText} />
                {pasteHint ? <p className="text-sm text-warn">{pasteHint}</p> : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={() => {
                    const p = parseFirstPastedPair(pasteText)
                    if (p) {
                      setCrewWord(p.crew)
                      setImposterWord(p.imposter)
                      setPasteHint(null)
                      onDismissPartyError?.()
                    } else {
                      setPasteHint(t('lobby.pasteHint'))
                    }
                  }}
                >
                  {t('lobby.loadFirstPair')}
                </Button>{' '}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={() => {
                    const pairs = parseAllPastedPairs(pasteText)
                    const p = pairs[Math.floor(Math.random() * pairs.length)]
                    if (p) {
                      setCrewWord(p.crew)
                      setImposterWord(p.imposter)
                      onDismissPartyError?.()
                    }
                    setPasteHint(p ? null : t('lobby.pasteHint'))
                  }}
                >
                  {t('lobby.loadRandomPair')}
                </Button>
              </div>

              <Suspense>
              {savedWordListsEnabled ? (
                <SavedWordListsPanel
                  key={savedListsVersion}
                  pasteText={pasteText}
                  onPasteTextChange={setPasteText}
                  onLoadPairIntoFields={(crew, imposter) => {
                    setCrewWord(crew)
                    setImposterWord(imposter)
                    onDismissPartyError?.()
                  }}
                  onClearPasteHint={() => setPasteHint(null)}
                />
              ) : null}
              {isSupabaseConfigured() ? (
                <SharedPacksPanel
                  pasteText={pasteText}
                  onPasteTextChange={setPasteText}
                  onSaved={
                    savedWordListsEnabled ? () => setSavedListsVersion((v) => v + 1) : undefined
                  }
                />
              ) : null}
              </Suspense>

              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground pt-2">
                {t('lobby.crewImposterSection')}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="crew-word">{t('lobby.crewWord')}</Label>
                  <Input
                    id="crew-word"
                    value={crewWord}
                    onChange={(e) => setCrewWord(e.target.value)}
                    maxLength={40}
                    placeholder={t('lobby.crewPlaceholder')}
                    autoComplete="off"
                    aria-label={t('lobby.crewWordAria')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="imposter-word">{t('lobby.imposterWord')}</Label>
                  <Input
                    id="imposter-word"
                    value={imposterWord}
                    onChange={(e) => setImposterWord(e.target.value)}
                    maxLength={40}
                    placeholder={t('lobby.imposterPlaceholder')}
                    autoComplete="off"
                    aria-label={t('lobby.imposterWordAria')}
                  />
                </div>
                {gameState.gameSettings.categoryOnly ? (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="word-category">{t('lobby.category')}</Label>
                    <Input
                      id="word-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      maxLength={40}
                      placeholder={t('lobby.categoryPlaceholder')}
                      autoComplete="off"
                    />
                  </div>
                ) : null}
              </div>
              {crewWord.trim() && imposterWord.trim() && pairIssue(crewWord, imposterWord) ? (
                <p role="status" className="text-sm text-warn">
                  {crewWord.trim()} / {imposterWord.trim()}:{' '}
                  {t(`pairCheck.${pairIssue(crewWord, imposterWord)}`)}
                </p>
              ) : null}
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-11 w-full sm:w-auto"
                  onClick={() => {
                    onDismissPartyError?.()
                    send({ type: 'SET_NEXT_WORDS', word: crewWord, imposterWord, category })
                  }}
                >
                  {t('lobby.useThese')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full sm:w-auto"
                  disabled={!gameState.hasCustomNextRound}
                  onClick={() => {
                    onDismissPartyError?.()
                    send({ type: 'CLEAR_NEXT_WORDS' })
                    setCrewWord('')
                    setImposterWord('')
                    setCategory('')
                  }}
                >
                  {t('lobby.useRandom')}
                </Button>
              </div>
            </LobbySection>
          ) : null}
          {isHost ? (
            <LobbySection title={t('lobby.gameRulesSection')} hint={t('lobby.rulesHint')}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="write-seconds">{t('lobby.writeSecondsLabel')}</Label>
                  <Input
                    id="write-seconds"
                    type="number"
                    min={10}
                    max={120}
                    key={`ws-${gameState.gameSettings.writeSeconds}`}
                    defaultValue={String(gameState.gameSettings.writeSeconds)}
                    className="tabular-nums"
                    onBlur={(e) => {
                      const v = parseInt(e.target.value, 10)
                      if (Number.isNaN(v)) return
                      changeRules({ writeSeconds: v })
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="max-clue-rounds">{t('lobby.maxClueRoundsLabel')}</Label>
                  <Input
                    id="max-clue-rounds"
                    type="number"
                    min={1}
                    max={20}
                    key={`mr-${gameState.gameSettings.maxClueRounds}`}
                    defaultValue={String(gameState.gameSettings.maxClueRounds)}
                    className="tabular-nums"
                    onBlur={(e) => {
                      const v = parseInt(e.target.value, 10)
                      if (Number.isNaN(v)) return
                      changeRules({ maxClueRounds: v })
                    }}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                  <Label htmlFor="vote-seconds">{t('lobby.voteSecondsLabel')}</Label>
                  <Input
                    id="vote-seconds"
                    type="number"
                    min={15}
                    max={180}
                    key={`vs-${gameState.gameSettings.voteSeconds}`}
                    defaultValue={String(gameState.gameSettings.voteSeconds)}
                    className="tabular-nums"
                    onBlur={(e) => {
                      const v = parseInt(e.target.value, 10)
                      if (Number.isNaN(v)) return
                      changeRules({ voteSeconds: v })
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="discussion-seconds">{t('discussion.settingLabel')}</Label>
                  <select
                    id="discussion-seconds"
                    className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground sm:w-auto"
                    value={gameState.gameSettings.discussionSeconds}
                    onChange={(e) => changeRules({ discussionSeconds: Number(e.target.value) })}
                  >
                    {DISCUSSION_SECONDS.map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? t('discussion.off') : t('discussion.seconds', { seconds: n })}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="match-target">{t('match.targetLabel')}</Label>
                  <select
                    id="match-target"
                    className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground sm:w-auto"
                    value={
                      gameState.gameSettings.seriesRounds > 0
                        ? `series-${gameState.gameSettings.seriesRounds}`
                        : String(gameState.gameSettings.matchTarget)
                    }
                    onChange={(e) => {
                      const [first, rounds] = e.target.value.split('-')
                      changeRules(
                        rounds
                          ? { matchTarget: 0, seriesRounds: Number(rounds) }
                          : { matchTarget: Number(first), seriesRounds: 0 }
                      )
                    }}
                  >
                    {MATCH_TARGETS.map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? t('match.noTarget') : t('match.points', { count: n })}
                      </option>
                    ))}
                    {SERIES_ROUNDS.filter((n) => n > 0).map((n) => (
                      <option key={`series-${n}`} value={`series-${n}`}>
                        {t('match.seriesOption', { rounds: n })}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {RULE_SWITCHES.map((key) => (
                <div
                  key={key}
                  className="flex items-start justify-between gap-4 rounded-xl border border-border/90 bg-muted/10 p-4 shadow-sm transition-colors hover:border-primary/25 hover:bg-muted/20"
                >
                  <div className="min-w-0 flex-1 space-y-1 pr-1">
                    <Label
                      htmlFor={`lobby-rule-${key}`}
                      className="cursor-pointer text-sm font-semibold leading-snug text-foreground"
                    >
                      {t(`lobby.${key}Label`)}
                    </Label>
                    <p
                      id={`lobby-rule-${key}-desc`}
                      className="text-xs leading-relaxed text-muted-foreground"
                    >
                      {t(`lobby.${key}Help`)}
                      {key === 'twoImposters' && players.length < TWO_IMPOSTER_MIN_PLAYERS
                        ? ` ${t('lobby.twoImpostersTooSmall', { count: players.length })}`
                        : ''}
                    </p>
                  </div>
                  <Switch
                    id={`lobby-rule-${key}`}
                    checked={gameState.gameSettings[key]}
                    onCheckedChange={(next) => changeRules({ [key]: next })}
                    aria-describedby={`lobby-rule-${key}-desc`}
                    className="mt-0.5"
                  />
                </div>
              ))}
            </LobbySection>
          ) : null}
          </CardContent>
        </Card>

        {friendsEnabled && !friendsOff ? (
          <Suspense>
          <FriendsPanel
            identityMode={identityMode}
            myUserId={myUserId}
            myAvatar={myAvatar}
            currentLobbyCode={webShareCode}
            lobbyPlayers={players.map((player) => ({
              id: player.id,
              name: player.name,
              avatar: player.avatar,
            }))}
            onJoinLobby={onJoinWebLobby}
          />
          </Suspense>
        ) : null}
      </div>
    </GameScreen>
    <ConfirmModal
      open={startAnywayOpen && isHost}
      onOpenChange={setStartAnywayOpen}
      title={t('ready.startTitle')}
      description={t('ready.startBody', { names: waitingOn.map((p) => p.name).join(', ') })}
      confirmLabel={t('ready.startAnyway')}
      cancelLabel={t('ready.wait')}
      onConfirm={() => send({ type: 'START_GAME' })}
    />
    {onCreateWebLobby ? (
      <ConfirmModal
        open={newLobbyModalOpen}
        onOpenChange={setNewLobbyModalOpen}
        title={t('lobby.newLobbyModalTitle')}
        description={t('lobby.newLobbyModalDesc')}
        confirmLabel={t('lobby.newLobbyConfirmAction')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          setCustomCreateCode('')
          onCreateWebLobby()
        }}
      />
    ) : null}
    </Fragment>
  )
}
