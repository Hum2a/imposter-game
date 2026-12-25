import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import {
  AppConfigWarning,
  AppErrorState,
  AppLoadingState,
} from './components/layout/AppStates'
import { ComfortControls } from './components/ComfortControls'
import { Announcer } from './components/Announcer'
import { PhaseBanner } from './components/PhaseBanner'
import { PhaseScreenTransition } from './components/PhaseScreenTransition'
import { WebProfileControls } from './components/WebProfileControls'
import { useDiscord } from './hooks/useDiscord'
import { useGameAnalytics } from './hooks/useGameAnalytics'
import { trackEvent } from './lib/analytics'
import { displayInviteCodeFromPartyRoomId } from './lib/party-room'
import { readSeatKey } from './lib/seat-key'
import { takeSeatCodeFromUrl } from './lib/seat-link'
import { calmForDevice, usePlain } from './lib/comfort'
import { watchFrames } from './lib/device'
import { isSupabaseConfigured } from './lib/supabase-client'
import { useParty } from './hooks/useParty'
import { useRecordLobbyJoin } from './hooks/useRecordLobbyJoin'
import { normalizedPartyKitHost } from './lib/partykit-host'
import { SWAPPED_NAME } from '../server/src/word-profanity'
import { setMidRound, useOnline } from './lib/offline'
import { PROTOCOL } from './lib/protocol'
import { reportError } from './lib/report-error'
import { fetchPartyJoinJwt, usePartyJoinJwtEnabled } from './lib/party-jwt-mint'
import { ConnectionNotices } from './components/Connection'
import { TableClock } from './components/TableClock'
import { useRememberRoom } from './hooks/useRememberRoom'
import { PhaseHint } from './components/PhaseHint'
import { RulesDrawer } from './components/RulesDrawer'
import { SpectatorPick } from './components/SpectatorPick'
import { TableMenu } from './components/TableMenu'
import { Button } from './components/ui/button'
import { LanguageSwitcher } from './components/LanguageSwitcher'
import { isWebAvatarId } from '@/data/avatar-presets'
import { ThemeToggle } from './components/ThemeToggle'
import { PhaseSounds, SoundControls } from './sfx'
import { GameAtmosphere } from './components/fun/GameAtmosphere'
import Lobby from './screens/Lobby'
import Game from './screens/Game'
import ClueReveal from './screens/ClueReveal'
import Discussion from './screens/Discussion'
import Voting from './screens/Voting'
import Defence from './screens/Defence'
import FinalGuess from './screens/FinalGuess'
import Reveal from './screens/Reveal'
import { useDiscordPresence } from './hooks/useDiscordPresence'
import type { Phase } from './types/game'

// Only after somebody opens the link from a reset email.
const PasswordRecoveryOverlay = lazy(() => import('./components/PasswordRecoveryOverlay').then((m) => ({ default: m.PasswordRecoveryOverlay })))

function InlineCode({ children }: { children?: ReactNode }) {
  return (
    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
      {children}
    </code>
  )
}

const DISCORD_MOCK_ENABLED = import.meta.env.VITE_DISCORD_MOCK === '1'

export default function App() {
  const { t } = useTranslation()
  // Only worth counting frames while there is decoration to drop.
  const plain = usePlain()
  useEffect(() => (plain ? undefined : watchFrames(calmForDevice)), [plain])
  const partyJwtMode = usePartyJoinJwtEnabled()
  const {
    auth,
    error,
    discordSdk,
    partyRoomId,
    webMode,
    webIdentityMode,
    webAuthBusy,
    webProfileError,
    webProfileInfoKey,
    clearWebProfileError,
    clearWebProfileInfo,
    setWebDisplayName,
    setWebAvatarPreset,
    setWebDiscordProfileAvatar,
    webAvatarPresetId,
    usesDiscordProfileAvatar,
    enableWebCloud,
    disableWebCloud,
    signInDiscordOnWeb,
    signUpEmailOnWeb,
    signInEmailOnWeb,
    resetEmailPasswordOnWeb,
    passwordRecoveryOpen,
    completePasswordRecoveryOnWeb,
    cancelPasswordRecoveryOnWeb,
    webSupabaseEmail,
    webHasEmailPasswordProvider,
    changePasswordOnWeb,
    requestEmailChangeOnWeb,
    isDiscordActivity,
    joinWebPartyRoom,
    createNewWebLobby,
    joinLobbyError,
    clearJoinLobbyError,
    discordLobbySuffix,
    setDiscordLobbySuffix,
  } = useDiscord()
  const partyHost = normalizedPartyKitHost()
  const {
    gameState,
    send,
    connection,
    socketOpenNonce,
    partyErrorCode,
    clearPartyError,
    roundReceipt,
    seatCode,
    seatClaim,
  } =
    useParty(partyRoomId ?? undefined, auth?.user.id)

  useDiscordPresence(discordSdk, Boolean(auth), gameState)

  useGameAnalytics(gameState, auth?.user.id)

  useRememberRoom(partyRoomId, gameState, auth?.user.id)

  useRecordLobbyJoin({
    partyRoomId: partyRoomId ?? undefined,
    userId: auth?.user.id,
    gameState,
  })

  useEffect(() => {
    if (!error) return
    trackEvent('ClientError', { area: 'discord_setup' })
    reportError('discord', new Error(error))
  }, [error])

  useEffect(() => {
    if (partyErrorCode) trackEvent('PartyError', { code: partyErrorCode })
  }, [partyErrorCode])

  useEffect(() => {
    if (joinLobbyError) trackEvent('JoinLobbyError', { reason: 'invalid_code' })
  }, [joinLobbyError])

  const online = useOnline()
  const inRound = Boolean(gameState && gameState.phase !== 'lobby')
  useEffect(() => {
    setMidRound(inRound)
    return () => setMidRound(false)
  }, [inRound])

  const [linkedSeat] = useState(takeSeatCodeFromUrl)
  const seatToClaim = useRef(linkedSeat)
  const [claimNoticeClosed, setClaimNoticeClosed] = useState(false)

  // On a new device a guest takes the name and picture along with the seat.
  useEffect(() => {
    if (!seatClaim?.ok || !webMode || webIdentityMode !== 'guest') return
    if (seatClaim.name) setWebDisplayName(seatClaim.name)
    const avatarId = seatClaim.avatar.replace(/^p:/, '')
    if (isWebAvatarId(avatarId)) setWebAvatarPreset(avatarId)
  }, [seatClaim, webMode, webIdentityMode, setWebDisplayName, setWebAvatarPreset])

  const seatTaken = partyErrorCode === 'SEAT_TAKEN'
  const [joinRetry, setJoinRetry] = useState(0)

  // The old connection may still hold the seat for its 45s grace; keep asking.
  useEffect(() => {
    if (!seatTaken) return
    const id = window.setInterval(() => setJoinRetry((n) => n + 1), 8_000)
    return () => window.clearInterval(id)
  }, [seatTaken])

  useEffect(() => {
    if (connection !== 'open' || !auth) return
    let cancelled = false
    const accessToken = auth.access_token
    const hasRealDiscordToken =
      Boolean(accessToken) &&
      !accessToken!.startsWith('browser-dev') &&
      accessToken !== 'mock'

    void (async () => {
      let partyJwt: string | undefined
      if (partyJwtMode && isDiscordActivity && partyRoomId && hasRealDiscordToken && accessToken) {
        const pj = await fetchPartyJoinJwt(accessToken, partyRoomId)
        if (!cancelled && pj) partyJwt = pj
      }

      if (cancelled) return

      const claim = seatToClaim.current
      seatToClaim.current = null
      send({
        type: 'JOIN',
        userId: auth.user.id,
        name: auth.user.global_name ?? auth.user.username,
        avatar: auth.user.avatar ?? '',
        seatKey: readSeatKey(),
        protocol: PROTOCOL,
        ...(claim ? { seatCode: claim } : {}),
        ...(partyJwt ? { partyJwt } : {}),
        ...(isDiscordActivity &&
        hasRealDiscordToken &&
        accessToken &&
        !partyJwtMode
          ? { accessToken }
          : {}),
      })
    })()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- JOIN on socket open + stable identity fields (omit `auth` ref churn)
  }, [
    connection,
    socketOpenNonce,
    send,
    isDiscordActivity,
    auth?.user.id,
    auth?.user.global_name,
    auth?.user.username,
    auth?.user.avatar,
    auth?.access_token,
    partyJwtMode,
    joinRetry,
  ])

  if (error) {
    return (
      <AppErrorState
        message={error}
        hint={
          <>
            <p className="mb-3">
              <Trans
                i18nKey="app.discordErrorHintP1"
                components={{
                  code0: <InlineCode />,
                  code1: <InlineCode />,
                  code2: <InlineCode />,
                }}
              />
            </p>
            <p>
              <Trans
                i18nKey="app.discordErrorHintP2"
                components={{ code0: <InlineCode /> }}
              />
            </p>
          </>
        }
      />
    )
  }

  if (!auth) {
    return <AppLoadingState label={t('app.connecting')} />
  }

  if (!partyHost) {
    return (
      <AppConfigWarning
        title={t('app.gameServerNotConfigured')}
        body={t('app.gameServerNotConfiguredBody')}
        codeHint={
          <Trans
            i18nKey={
              import.meta.env.PROD ? 'app.partyHostHintProduction' : 'app.partyHostHint'
            }
            components={{
              code0: <InlineCode />,
              code1: <InlineCode />,
              code2: <InlineCode />,
              code3: <InlineCode />,
            }}
          />
        }
      />
    )
  }

  if (partyErrorCode === 'OLD_CLIENT') {
    return (
      <AppConfigWarning
        title={t('update.oldTitle')}
        body={
          <>
            <span className="block">{t('update.oldBody')}</span>
            <Button type="button" className="mt-4 min-h-11" onClick={() => window.location.reload()}>
              {t('update.now')}
            </Button>
          </>
        }
      />
    )
  }

  if (partyErrorCode === 'FULL') {
    return (
      <AppLoadingState
        label={t('table.FULL')}
        description={
          <>
            {t('table.FULL_help')}{' '}
            {isDiscordActivity ? null : (
              <a href="/" className="font-semibold text-foreground underline underline-offset-4">
                {t('table.openOwn')}
              </a>
            )}
          </>
        }
      />
    )
  }

  if (partyErrorCode === 'QUIET' || partyErrorCode === 'KICKED' || partyErrorCode === 'BANNED' || partyErrorCode === 'BLOCKED' || partyErrorCode === 'SEAT_MOVED') {
    return (
      <AppConfigWarning
        title={t(`table.${partyErrorCode}`)}
        body={
          <>
            <span className="block">{t(`table.${partyErrorCode}_help`)}</span>
            {partyErrorCode === 'BANNED' || partyErrorCode === 'BLOCKED' ? null : (
              <Button type="button" className="mt-4 min-h-11" onClick={() => window.location.reload()}>
                {t(partyErrorCode === 'SEAT_MOVED' ? 'table.joinAsNew' : 'table.rejoin')}
              </Button>
            )}
          </>
        }
      />
    )
  }

  if (!gameState) {
    if (!online) {
      return (
        <AppLoadingState
          label={t('offline.title')}
          description={
            <>
              {t('offline.body')}{' '}
              <a href="/tutorial" className="font-semibold text-foreground underline underline-offset-4">
                {t('offline.practise')}
              </a>
            </>
          }
        />
      )
    }
    if (connection === 'closed') {
      return (
        <AppLoadingState
          label={t('app.reconnectingGameServer')}
          description={
            <>
              {t('app.reconnectingGameServerDesc')}{' '}
              {isDiscordActivity ? null : (
                <a href="/tutorial" className="font-semibold text-foreground underline underline-offset-4">
                  {t('offline.practise')}
                </a>
              )}
            </>
          }
        />
      )
    }
    return <AppLoadingState label={t('app.connectingGameServer')} />
  }

  // `null` means the server refused or has not seated this socket, even if the id is in play.
  const me = gameState.viewerId === null ? undefined : gameState.players[auth.user.id]
  const myName = auth.user.global_name ?? auth.user.username
  if (!me) {
    if (partyErrorCode === 'JOIN_VERIFY_FAILED') {
      return (
        <AppConfigWarning
          title={t('app.verifyDiscordFailed')}
          body={t('app.verifyDiscordFailedBody')}
        />
      )
    }
    if (partyErrorCode === 'JOIN_NEED_TOKEN') {
      return (
        <AppConfigWarning
          title={t('app.discordTokenRequired')}
          body={t('app.discordTokenRequiredBody')}
        />
      )
    }
    if (partyErrorCode === 'JOIN_PARTY_JWT_REQUIRED') {
      return (
        <AppConfigWarning title={t('app.partyJwtRequired')} body={t('app.partyJwtRequiredBody')} />
      )
    }
    if (partyErrorCode === 'JOIN_PARTY_JWT_INVALID') {
      return (
        <AppConfigWarning title={t('app.partyJwtInvalid')} body={t('app.partyJwtInvalidBody')} />
      )
    }
    if (partyErrorCode === 'JOIN_PARTY_JWT_MISCONFIG') {
      return (
        <AppConfigWarning title={t('app.partyJwtMisconfig')} body={t('app.partyJwtMisconfigBody')} />
      )
    }
    if (seatTaken) {
      return <AppConfigWarning title={t('app.seatTaken')} body={t('app.seatTakenBody')} />
    }
    if (partyErrorCode === 'JOIN_RATE_LIMITED') {
      return (
        <AppConfigWarning title={t('app.joinRateLimited')} body={t('app.joinRateLimitedBody')} />
      )
    }
    if (gameState.phase !== 'lobby') {
      return (
        <AppLoadingState
          label={t('app.joiningRound')}
          description={t('app.joiningRoundDesc')}
        />
      )
    }
    return <AppLoadingState label={t('app.joiningRoom')} />
  }

  const isHost = gameState.hostId === auth.user.id
  const props = { gameState, send, me, isHost, auth }

  const shell = (body: ReactNode, phase: Phase) => (
    <GameAtmosphere>
    <div className="relative z-10 flex min-h-svh flex-col text-foreground">
      <a
        href="#game"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:font-semibold focus:text-primary-foreground"
        onClick={(e) => {
          // The address stays an invite link.
          e.preventDefault()
          document.getElementById('game')?.focus()
        }}
      >
        {t('app.skipToGame')}
      </a>
      {DISCORD_MOCK_ENABLED && !isDiscordActivity ? (
        <div
          className="border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-center text-sm text-amber-950 dark:text-amber-100"
          role="note"
        >
          <Trans
            i18nKey="app.mockModeBanner"
            components={{
              code0: <InlineCode />,
              code1: <InlineCode />,
            }}
          />
        </div>
      ) : null}
      {connection === 'closed' || !online ? (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-500 bg-amber-100 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-center text-sm font-semibold text-amber-950 dark:bg-amber-950 dark:text-amber-100"
          role="status"
          aria-live="polite"
        >
          {t(online ? 'app.reconnectBanner' : 'offline.banner')}
        </div>
      ) : null}
        <PhaseSounds phase={phase} seats={Object.keys(gameState.players).length} />
        <TableMenu
          gameState={gameState}
          myId={auth.user.id}
          send={send}
          roomCode={
            webMode && partyRoomId?.startsWith('lobby-')
              ? displayInviteCodeFromPartyRoomId(partyRoomId)
              : null
          }
          seatCode={seatCode}
        >
          <ThemeToggle />
          <LanguageSwitcher />
          <ComfortControls />
          <SoundControls />
          <RulesDrawer gameState={gameState} />
        </TableMenu>
        {seatClaim && !claimNoticeClosed ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-3 border-b border-border bg-muted px-4 py-2 text-sm text-foreground"
          >
            {t(seatClaim.ok ? 'table.claimed' : 'table.claimFailed')}
            <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => setClaimNoticeClosed(true)}>
              {t('lobby.dismiss')}
            </Button>
          </div>
        ) : null}
        {me.name === SWAPPED_NAME && myName !== SWAPPED_NAME ? (
          <p role="status" className="border-b border-border bg-muted px-4 py-2 text-center text-sm text-foreground">
            {t('table.nameSwapped', { name: SWAPPED_NAME })}
          </p>
        ) : null}
        {webMode ? (
          <>
            {passwordRecoveryOpen ? <Suspense fallback={null}><PasswordRecoveryOverlay
              open
              busy={webAuthBusy}
              apiError={webProfileError}
              onDismissApiError={clearWebProfileError}
              onSubmit={completePasswordRecoveryOnWeb}
              onCancel={cancelPasswordRecoveryOnWeb}
            /></Suspense> : null}
            <WebProfileControls
              displayName={myName}
              profileUserId={auth.user.id}
              profileAvatarWire={auth.user.avatar ?? null}
              onSave={setWebDisplayName}
              avatarPresetId={webAvatarPresetId}
              onAvatarPresetChange={setWebAvatarPreset}
              usesDiscordProfileAvatar={usesDiscordProfileAvatar}
              onUseDiscordProfilePicture={setWebDiscordProfileAvatar}
              identityMode={webIdentityMode}
              supabaseConfigured={isSupabaseConfigured()}
              busy={webAuthBusy}
              profileError={passwordRecoveryOpen ? null : webProfileError}
              profileInfoKey={webProfileInfoKey}
              onDismissProfileError={clearWebProfileError}
              onDismissProfileInfo={clearWebProfileInfo}
              onEnableCloud={enableWebCloud}
              onDisableCloud={disableWebCloud}
              onSignInDiscord={signInDiscordOnWeb}
              onSignUpEmail={signUpEmailOnWeb}
              onSignInEmail={signInEmailOnWeb}
              onResetEmailPassword={resetEmailPasswordOnWeb}
              accountEmail={webSupabaseEmail}
              hasEmailPasswordProvider={webHasEmailPasswordProvider}
              onChangePassword={changePasswordOnWeb}
              onRequestEmailChange={requestEmailChangeOnWeb}
              gamePhase={phase}
            />
          </>
        ) : null}
        <div className="flex min-h-0 flex-1 flex-col">{body}</div>
    </div>
    </GameAtmosphere>
  )

  const phaseBody = (p: Phase) => {
    switch (p) {
      case 'lobby':
        return (
          <Lobby
            {...props}
            partyRoomId={partyRoomId ?? ''}
            webMode={webMode}
            isDiscordActivity={isDiscordActivity}
            onJoinWebLobby={joinWebPartyRoom}
            onCreateWebLobby={createNewWebLobby}
            joinLobbyError={joinLobbyError}
            onDismissJoinLobbyError={clearJoinLobbyError}
            discordLobbySuffix={discordLobbySuffix}
            onDiscordLobbySuffixChange={setDiscordLobbySuffix}
            onDiscordInvite={
              // Discord refuses this in direct messages.
              discordSdk?.guildId ? () => discordSdk.commands.openInviteDialog() : undefined
            }
            partyErrorCode={partyErrorCode}
            onDismissPartyError={clearPartyError}
            savedWordListsEnabled={
              webMode && isSupabaseConfigured() && webIdentityMode !== 'guest'
            }
            friendsEnabled={webMode && isSupabaseConfigured()}
            identityMode={webIdentityMode}
            myUserId={auth.user.id}
            myAvatar={auth.user.avatar ?? ''}
          />
        )
      case 'clue_write':
        return (
          <Game
            key={`clue-${gameState.round}-${gameState.clueCycle}`}
            partyRoomId={partyRoomId ?? ''}
            {...props}
            partyErrorCode={partyErrorCode}
            onDismissPartyError={clearPartyError}
          />
        )
      case 'clue_reveal':
        return (
          <ClueReveal
            {...props}
            partyErrorCode={partyErrorCode}
            onDismissPartyError={clearPartyError}
          />
        )
      case 'voting':
        return <Voting key={gameState.voteSession} {...props} />
      case 'discussion':
        return <Discussion {...props} />
      case 'defence':
        return (
          <Defence
            key={gameState.voteSession}
            {...props}
            partyErrorCode={partyErrorCode}
            onDismissPartyError={clearPartyError}
          />
        )
      case 'final_guess':
        return <FinalGuess {...props} />
      case 'reveal':
        return <Reveal {...props} partyRoomId={partyRoomId ?? ''} roundReceipt={roundReceipt} />
      default:
        return (
          <div className="flex flex-1 items-center justify-center text-muted-foreground">
            {t('app.unknownPhase')}
          </div>
        )
    }
  }

  return shell(
    <>
    <Announcer gameState={gameState} myId={me.id} />
    <PhaseBanner phase={gameState.phase} />
    <PhaseScreenTransition phase={gameState.phase}>
      {(p) => (
        <>
          <TableClock gameState={gameState} isHost={isHost} send={send} />
          <ConnectionNotices gameState={gameState} myId={me.id} />
          {me.isSpectator ? null : <PhaseHint key={p} phase={p} />}
          {/* Nothing counts while paused, so nothing can be pressed. */}
          <div className={gameState.pausedAt ? 'opacity-50' : 'contents'} inert={gameState.pausedAt != null}>
            {phaseBody(p)}
          </div>
          {me.isSpectator && p === gameState.phase ? (
            <SpectatorPick gameState={gameState} send={send} />
          ) : null}
        </>
      )}
    </PhaseScreenTransition>
    </>,
    gameState.phase
  )
}
