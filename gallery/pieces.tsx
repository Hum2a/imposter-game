import type { ReactNode } from 'react'
import tables from 'virtual:tables'

import { AppErrorState, AppLoadingState } from '@/components/layout/AppStates'
import { Avatar } from '@/components/Avatar'
import { AvatarPresetPicker } from '@/components/AvatarPresetPicker'
import { CaseClosed } from '@/components/CaseClosed'
import { ChampionShare } from '@/components/ChampionShare'
import { ClueMutatorRule } from '@/components/ClueMutatorRule'
import { ComfortControls } from '@/components/ComfortControls'
import { ConfirmModal } from '@/components/ConfirmModal'
import { ConnectionBadge } from '@/components/Connection'
import DecryptedText from '@/components/DecryptedText'
import { DiscordInvite } from '@/components/DiscordInvite'
import { FaceStrip } from '@/components/FaceStrip'
import { FriendsPanel } from '@/components/FriendsPanel'
import FuzzyText from '@/components/FuzzyText'
import { InviteHandoff } from '@/components/fun/InviteHandoff'
import { SuspectTable } from '@/components/fun/SuspectTable'
import { ClueIcon, ImposterIcon, SuspicionIcon, VoteIcon } from '@/components/icons'
import { InviteQr, QrCode } from '@/components/InviteQr'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { LoadFailed } from '@/components/LoadFailed'
import { LobbySection } from '@/components/LobbySection'
import Magnet from '@/components/Magnet'
import { NextRoundPlan } from '@/components/NextRoundPlan'
import { PairCheck } from '@/components/PairCheck'
import { PairRating } from '@/components/PairRating'
import { PeekCard } from '@/components/PeekCard'
import { PhaseHint } from '@/components/PhaseHint'
import { PublicTableSwitch } from '@/components/PublicTableSwitch'
import { ReactionTray } from '@/components/ReactionTray'
import { ReadyCheck } from '@/components/ReadyCheck'
import { BadgeChip, RecordCard, RecordSkeleton } from '@/components/RecordCard'
import { ReplayShare } from '@/components/ReplayShare'
import { ReportTable } from '@/components/ReportTable'
import { ResultShare } from '@/components/ResultShare'
import { RulesDrawer } from '@/components/RulesDrawer'
import { RuleWheel } from '@/components/RuleWheel'
import { SeatedTable } from '@/components/SeatedTable'
import { SpectatorPick } from '@/components/SpectatorPick'
import SpotlightCard from '@/components/SpotlightCard'
import { Standings } from '@/components/Standings'
import StarBorder from '@/components/StarBorder'
import { SuspectCreator } from '@/components/SuspectCreator'
import { TableClock } from '@/components/TableClock'
import { TableTalk } from '@/components/TableTalk'
import { ThemeToggle } from '@/components/ThemeToggle'
import { TimerRing } from '@/components/TimerRing'
import { TutorialRound } from '@/components/TutorialRound'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { VoteTally } from '@/components/VoteTally'
import { WebAccountSettingsSection } from '@/components/WebAccountSettingsSection'
import { WheelRule } from '@/components/WheelRule'
import YourData from '@/components/YourData'
import type { RoundFact } from '@/lib/player-record'

export type Piece = { name: string; file: string; use: string; show: ReactNode }

const nothing = () => {}
const row = (children: ReactNode) => <div className="flex flex-wrap items-center gap-3">{children}</div>
const people = Object.values(tables.lobby.players)
const [me, priya] = people as [(typeof people)[0], (typeof people)[0]]
const standings = people.map((p, i) => ({ id: p.id, name: p.name, points: 9 - 2 * i }))
const imposters = Object.values(tables.result.players).filter((p) => p.isImposter)
const rounds: RoundFact[] = [
  { w: true, i: false, v: 'right', n: 5, r: 'caught_imposter', h: true, k: 'mixed' },
  { w: true, i: true, v: 'wrong', n: 5, r: 'wrong_accusation', h: false, k: 'food' },
  { w: false, i: false, v: 'skip', n: 6, r: 'wrong_accusation', h: false, k: 'mixed' },
]
const variants = ['default', 'secondary', 'outline', 'destructive', 'ghost', 'link'] as const

/** Every component, with something real in it. `tests/gallery.test.ts` fails when one is missing. */
export const PIECES: Piece[] = [
  {
    name: 'Button',
    file: 'ui/button.tsx',
    use: '<Button variant="outline" busy={saving} onClick={save}>Save</Button>',
    show: (
      <>
        {row(variants.map((v) => <Button key={v} variant={v}>{v}</Button>))}
        {row(variants.map((v) => <Button key={v} variant={v} disabled>{v}</Button>))}
        {row(variants.map((v) => <Button key={v} variant={v} busy>{v}</Button>))}
        {row(<><Button size="sm">small</Button><Button size="lg">large</Button><Button size="icon" aria-label="Clue"><ClueIcon /></Button></>)}
      </>
    ),
  },
  {
    name: 'Input',
    file: 'ui/input.tsx, ui/label.tsx',
    use: '<Label htmlFor="name">Name</Label>\n<Input id="name" aria-invalid={wrong} />',
    show: (
      <>
        <Label htmlFor="g1">Label</Label>
        <Input id="g1" placeholder="Empty" />
        <Input aria-label="Filled" defaultValue="marmalade" />
        <Input aria-label="Wrong" aria-invalid defaultValue="not a word!" />
        <Input aria-label="Off" disabled defaultValue="Cannot be changed" />
      </>
    ),
  },
  {
    name: 'Switch',
    file: 'ui/switch.tsx',
    use: '<Switch checked={on} onCheckedChange={setOn} aria-label="Turn order" />',
    show: row([[true, false], [false, false], [true, true], [false, true]].map(([on, off], i) => <Switch key={i} checked={on!} disabled={off} onCheckedChange={nothing} aria-label={`Switch ${i}`} />)),
  },
  { name: 'Badge', file: 'ui/badge.tsx', use: '<Badge variant="outline">Host</Badge>', show: row(variants.map((v) => <Badge key={v} variant={v}>{v}</Badge>)) },
  {
    name: 'Alert',
    file: 'ui/alert.tsx',
    use: '<Alert variant="destructive"><AlertTitle>…</AlertTitle><AlertDescription>…</AlertDescription></Alert>',
    show: (['default', 'destructive'] as const).map((v) => <Alert key={v} variant={v}><AlertTitle>Somebody left</AlertTitle><AlertDescription>The round goes on without them.</AlertDescription></Alert>),
  },
  {
    name: 'Card',
    file: 'ui/card.tsx, ui/separator.tsx',
    use: '<Card><CardHeader><CardTitle>…</CardTitle></CardHeader><CardContent>…</CardContent></Card>',
    show: <Card><CardHeader><CardTitle>Case file</CardTitle><CardDescription>What it is about.</CardDescription></CardHeader><CardContent className="flex flex-col gap-3"><p>Anything dealt onto the table.</p><Separator /><p>And more of it.</p></CardContent></Card>,
  },
  { name: 'Skeleton', file: 'ui/skeleton.tsx', use: '{rows === null ? <Skeleton className="h-20" /> : <Rows />}', show: <><Skeleton className="h-6 w-40" /><Skeleton className="h-20" /></> },
  { name: 'LoadFailed', file: 'LoadFailed.tsx', use: '<LoadFailed onRetry={load}>{t(\'states.stuckDesc\')}</LoadFailed>', show: <LoadFailed onRetry={nothing}>We couldn’t fetch it. It may be your connection, or ours.</LoadFailed> },
  {
    name: 'Icons',
    file: 'icons.tsx',
    use: '<SuspicionIcon className="size-4" />',
    show: row([ImposterIcon, ClueIcon, VoteIcon, SuspicionIcon].flatMap((Icon, i) => ['size-4', 'size-6', 'size-12'].map((s) => <Icon key={`${i}${s}`} className={s} />))),
  },
  { name: 'Words', file: 'src/index.css', use: '<span className="stamp">Guilty</span> <span className="evidence-tag">crunchy</span> <code>ABC123</code>', show: <>{row(<><span className="stamp">Guilty</span><span className="evidence-tag">crunchy</span><code>ABC123</code></>)}<p className="font-display text-3xl">Display: who is lying?</p><p>Body: everybody gives one clue. 0123456789</p>{row(<><span className="text-good">It worked</span><span className="text-warn">Take care</span><span className="text-destructive">It did not</span><span className="text-muted-foreground">Quiet</span></>)}</> },
  { name: 'ConfirmModal', file: 'ConfirmModal.tsx, ui/alert-dialog.tsx', use: '<ConfirmModal open={asking} onOpenChange={setAsking} title description confirmLabel cancelLabel variant="destructive" onConfirm={remove} />', show: <><ConfirmModal open={false} onOpenChange={nothing} title="" description="" confirmLabel="" cancelLabel="" onConfirm={nothing} /><p>Opens over the page. Press a report button below to see one.</p></> },
  { name: 'ReportTable', file: 'ReportTable.tsx', use: '<ReportTable code={x.code} name={x.host} />', show: <ReportTable code="ABC123" name="Priya’s table" /> },
  { name: 'AppStates', file: 'layout/AppStates.tsx', use: '<AppLoadingState label="…" />', show: <><AppLoadingState label="Finding your seat" description="It takes a moment." /><AppErrorState message="No table here" hint="Check the code." /></> },
  { name: 'Avatar', file: 'Avatar.tsx, SuspectAvatar.tsx', use: '<Avatar user={player} size={40} />', show: row(<>{people.map((p) => <Avatar key={p.id} user={p} size={64} />)}<Avatar user={{ id: 'x', name: 'Fox', avatar: 'w:fox' }} size={64} /></>) },
  { name: 'AvatarPresetPicker', file: 'AvatarPresetPicker.tsx', use: '<AvatarPresetPicker value={id} onChange={setId} />', show: <AvatarPresetPicker value="fox" onChange={nothing} /> },
  { name: 'SuspectCreator', file: 'SuspectCreator.tsx', use: '<SuspectCreator value={face} playerId={id} onChange={setFace} />', show: <SuspectCreator value={null} playerId="p1" onChange={nothing} /> },
  { name: 'TimerRing', file: 'TimerRing.tsx', use: '<TimerRing label="Time left" endsAt={state.voteEndsAt} total={60} mine />', show: row([45, 8].map((s) => <TimerRing key={s} label="Time left" endsAt={1_000_000 + s * 1000} pausedAt={1_000_000} total={60} />)) },
  { name: 'TableClock', file: 'TableClock.tsx', use: '<TableClock gameState isHost send />', show: <TableClock gameState={tables.clue} isHost send={nothing} /> },
  { name: 'PeekCard', file: 'PeekCard.tsx', use: '<PeekCard>{word}</PeekCard>', show: <PeekCard><p className="font-display text-3xl">apple</p></PeekCard> },
  {
    name: 'SeatedTable',
    file: 'SeatedTable.tsx',
    use: '<SeatedTable seats meId label centre pointing />',
    show: <SeatedTable meId={me.id} label="Seats" centre="Who?" pointing={{ [me.id]: priya.id }} seats={people.map((p, i) => ({ id: p.id, heat: i / 5, content: <><Avatar user={p} size={36} /><span className="font-medium">{p.name}</span></> }))} />,
  },
  { name: 'ConnectionBadge', file: 'Connection.tsx', use: '<ConnectionBadge player={p} />', show: row(<><ConnectionBadge player={priya} /><ConnectionBadge player={{ ...priya, awayUntil: 4e12 }} pausedAt={1} /></>) },
  { name: 'ReadyCheck', file: 'ReadyCheck.tsx', use: '<ReadyCheck ready={me.ready} send={send} />', show: <><ReadyCheck ready={false} send={nothing} /><ReadyCheck ready send={nothing} /></> },
  { name: 'ReactionTray', file: 'ReactionTray.tsx, ReactionBubble.tsx', use: '<ReactionTray players canReact send />', show: <ReactionTray players={tables.lobby.players} canReact send={nothing} /> },
  { name: 'SpectatorPick', file: 'SpectatorPick.tsx', use: '<SpectatorPick gameState send />', show: <SpectatorPick gameState={tables.clues} send={nothing} /> },
  { name: 'ClueMutatorRule', file: 'ClueMutatorRule.tsx', use: '<ClueMutatorRule mutator={state.clueMutator} />', show: <><ClueMutatorRule mutator={{ kind: 'banned_letter', value: 'e' }} /><ClueMutatorRule mutator={{ kind: 'emoji' }} /></> },
  { name: 'WheelRule', file: 'WheelRule.tsx', use: '<WheelRule id={state.wheel} />', show: <WheelRule id="stakes" /> },
  { name: 'RuleWheel', file: 'RuleWheel.tsx', use: '<RuleWheel result={state.wheelResult} onRespin={respin} />', show: <RuleWheel result={{ id: 'double', respun: false }} onRespin={nothing} /> },
  { name: 'PhaseHint', file: 'PhaseHint.tsx', use: '<PhaseHint phase={state.phase} />', show: <PhaseHint phase="voting" /> },
  { name: 'RulesDrawer', file: 'RulesDrawer.tsx', use: '<RulesDrawer gameState />', show: row(<RulesDrawer gameState={tables.clue} />) },
  { name: 'VoteTally', file: 'VoteTally.tsx', use: '<VoteTally votes players />', show: <VoteTally votes={tables.result.votes} players={tables.result.players} /> },
  {
    name: 'CaseClosed',
    file: 'CaseClosed.tsx, ui/border-beam.tsx, fun/VerdictEffects.tsx',
    use: '<CaseClosed step still onSkip verdict outcome imposters words awards />',
    show: <CaseClosed step={3} still onSkip={nothing} verdict="The table got it right." outcome="won" imposters={imposters} awards={[]} words={[{ label: 'Crew', word: 'apple', imposter: false }, { label: 'Imposter', word: 'orange', imposter: true }]} />,
  },
  { name: 'Standings', file: 'Standings.tsx', use: '<Standings title rows target={10} />', show: <Standings title="Standings" rows={standings} target={10} /> },
  { name: 'ChampionShare', file: 'ChampionShare.tsx', use: '<ChampionShare winners rows seriesRounds />', show: <ChampionShare winners={standings.slice(0, 1)} rows={standings} seriesRounds={3} /> },
  { name: 'ResultShare', file: 'ResultShare.tsx', use: '<ResultShare card imposters playing />', show: <ResultShare playing={false} imposters={imposters} card={{ verdict: 'Caught!', imposters: 'Tom', words: [], awards: [], scores: [], url: 'imposter-game.site' }} /> },
  { name: 'ReplayShare', file: 'ReplayShare.tsx', use: '<ReplayShare link sharerName canShare canRemove send />', show: <ReplayShare link={null} sharerName="" canShare canRemove={false} send={nothing} /> },
  { name: 'PairRating', file: 'PairRating.tsx', use: '<PairRating ratings userId onRate />', show: <PairRating ratings={{ p1: 'good' }} userId="p2" onRate={nothing} /> },
  { name: 'NextRoundPlan', file: 'NextRoundPlan.tsx', use: '<NextRoundPlan gameState isHost send />', show: <NextRoundPlan gameState={tables.result} isHost send={nothing} /> },
  { name: 'RecordCard', file: 'RecordCard.tsx', use: '{rounds ? <RecordCard rounds={rounds} /> : <RecordSkeleton />}', show: <>{row(<><BadgeChip id="hawk_eye" earned /><BadgeChip id="hawk_eye" earned={false} /></>)}<RecordCard rounds={rounds} /><RecordSkeleton /></> },
  { name: 'LobbySection', file: 'LobbySection.tsx', use: '<LobbySection title="House rules" hint="3 on">…</LobbySection>', show: <><LobbySection title="Closed" hint="3 on">Hidden</LobbySection><LobbySection title="Open" defaultOpen>What is inside.</LobbySection></> },
  { name: 'PublicTableSwitch', file: 'PublicTableSwitch.tsx', use: '<PublicTableSwitch publicTable isHost code send />', show: <PublicTableSwitch publicTable={{ language: 'en' }} isHost code="ABC123" send={nothing} /> },
  { name: 'PairCheck', file: 'PairCheck.tsx', use: '<PairCheck text={pasted} />', show: <PairCheck text={'apple, orange\ncat, cat\nlonely'} /> },
  { name: 'InviteQr', file: 'InviteQr.tsx', use: '<InviteQr url={link} code="ABC123" />', show: <><InviteQr url="https://imposter-game.site/play/ABC123" code="ABC123" /><div className="w-44"><QrCode text="https://imposter-game.site/play/ABC123" label="Code" /></div></> },
  { name: 'DiscordInvite', file: 'DiscordInvite.tsx', use: '<DiscordInvite onInvite={invite} />', show: <DiscordInvite onInvite={async () => {}} /> },
  { name: 'FriendsPanel', file: 'FriendsPanel.tsx', use: '<FriendsPanel identityMode myUserId myAvatar currentLobbyCode lobbyPlayers />', show: <FriendsPanel identityMode="local" myUserId="p1" myAvatar="" currentLobbyCode="ABC123" lobbyPlayers={[]} /> },
  { name: 'TableTalk', file: 'TableTalk.tsx', use: '<TableTalk />', show: <TableTalk /> },
  { name: 'WebAccountSettingsSection', file: 'WebAccountSettingsSection.tsx', use: '<WebAccountSettingsSection accountEmail hasEmailPasswordProvider busy … />', show: <WebAccountSettingsSection accountEmail="you@example.com" hasEmailPasswordProvider busy={false} onChangePassword={nothing} onRequestEmailChange={nothing} onSendPasswordReset={nothing} onSignOutEverywhere={nothing} /> },
  { name: 'YourData', file: 'YourData.tsx', use: '<YourData online={signedIn} />', show: <><YourData online={false} /></> },
  { name: 'TutorialRound', file: 'TutorialRound.tsx', use: '<TutorialRound onExit exitLabel />', show: <TutorialRound onExit={nothing} exitLabel="Leave" /> },
  { name: 'FaceStrip', file: 'FaceStrip.tsx', use: '<FaceStrip players={writers} done={cluesSubmitted} />', show: <FaceStrip players={people} done={{ [me.id]: true }} /> },
  { name: 'InviteHandoff', file: 'fun/InviteHandoff.tsx', use: '<InviteHandoff />', show: <InviteHandoff /> },
  { name: 'SuspectTable', file: 'fun/SuspectTable.tsx', use: '<SuspectTable />', show: <SuspectTable /> },
  { name: 'Settings', file: 'ThemeToggle.tsx, LanguageSwitcher.tsx, ComfortControls.tsx, ComfortLabel.tsx, OnDemand.tsx', use: '<ThemeToggle /> <LanguageSwitcher /> <ComfortControls />', show: row(<><ThemeToggle /><LanguageSwitcher /><ComfortControls /></>) },
  { name: 'StarBorder', file: 'StarBorder.tsx', use: '<StarBorder as="a" href="/play" className="min-h-12 px-6">Play</StarBorder>', show: row(<StarBorder as="button" className="min-h-12 px-6 text-base font-semibold">The one main action</StarBorder>) },
  { name: 'SpotlightCard', file: 'SpotlightCard.tsx', use: '<SpotlightCard className="rounded-xl border border-border bg-card p-4">…</SpotlightCard>', show: <SpotlightCard className="rounded-xl border border-border bg-card p-4">A light follows the pointer.</SpotlightCard> },
  { name: 'Magnet', file: 'Magnet.tsx', use: '<Magnet><Button>Start</Button></Magnet>', show: row(<Magnet><Button>Leans towards the pointer</Button></Magnet>) },
  { name: 'FuzzyText', file: 'FuzzyText.tsx', use: '<FuzzyText>Imposter</FuzzyText>', show: <FuzzyText fontSize={48}>Imposter</FuzzyText> },
  { name: 'DecryptedText', file: 'DecryptedText.tsx', use: '<DecryptedText text={word} animateOn="view" />', show: <p><DecryptedText text="Point at someone to scramble this" /></p> },
]

/** Seen in the game itself, not here, and why. */
export const ELSEWHERE: Record<string, string> = {
  'ComfortMenu.tsx': 'opens from the Comfort button at the top',
  'Announcer.tsx': 'only speaks to screen readers',
  'AppErrorBoundary.tsx': 'shows after a crash',
  'BadgeToast.tsx': 'floats over the result',
  'ClickSpark.tsx': 'sparks after a click',
  'InstallCard.tsx': 'shows when a browser offers to install',
  'LobbyRules.tsx': 'under More rules in the lobby',
  'LobbyWords.tsx': 'under Words in the lobby',
  'MyRecord.tsx': 'RecordCard, with your own rounds',
  'PasswordRecoveryOverlay.tsx': 'covers the whole page',
  'PhaseBanner.tsx': 'only between phases',
  'PhaseScreenTransition.tsx': 'movement between screens',
  'RecentTables.tsx': 'needs tables you visited',
  'ReplayViewer.tsx': 'has its own page, /replay/…',
  'SavedWordListsPanel.tsx': 'needs an account',
  'SharedPacksPanel.tsx': 'needs an account',
  'TableMenu.tsx': 'the bar of a running table',
  'Toast.tsx': 'only at the foot of the screen, around BadgeToast and UpdateToast',
  'UpdateToast.tsx': 'shows when a new version is out',
  'WebGameHistoryCard.tsx': 'needs an account',
  'WebProfileControls.tsx': 'the bar at the top of the website',
  'fun/GameAtmosphere.tsx': 'the background of every page',
  'layout/GameScreen.tsx': 'the space around a game screen',
}
