import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { DISCUSSION_SECONDS, MATCH_TARGETS, SERIES_ROUNDS } from '@/data/presets'
import { sendRules } from '@/lib/host-rules'
import { RULE_SWITCHES, ruleNotes } from '@/lib/rules'
import type { ClientMessage, GameSettings } from '@/types/game'
import { LobbySection } from './LobbySection'

type LobbyRulesProps = {
  settings: GameSettings
  /** How many are here. Some rules need more. */
  players: number
  send: (msg: ClientMessage) => void
  onDismissPartyError?: () => void
}

/** Every rule the host can change. Drawn again only when a rule changed, not on every press at the table. */
export const LobbyRules = memo(function LobbyRules({ settings, players, send, onDismissPartyError }: LobbyRulesProps) {
  const { t } = useTranslation()
  const notes = ruleNotes(settings, players)
  const changeRules = (patch: Partial<GameSettings>) => sendRules(settings, patch, send, onDismissPartyError)

  return (
    <LobbySection title={t('lobby.gameRulesSection')} hint={t('lobby.rulesHint')}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="write-seconds">{t('lobby.writeSecondsLabel')}</Label>
          <Input
            id="write-seconds"
            type="number"
            min={10}
            max={120}
            key={`ws-${settings.writeSeconds}`}
            defaultValue={String(settings.writeSeconds)}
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
            key={`mr-${settings.maxClueRounds}`}
            defaultValue={String(settings.maxClueRounds)}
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
            key={`vs-${settings.voteSeconds}`}
            defaultValue={String(settings.voteSeconds)}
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
            value={settings.discussionSeconds}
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
              settings.seriesRounds > 0
                ? `series-${settings.seriesRounds}`
                : String(settings.matchTarget)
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
              {notes[key] ? <span className="mt-1 block font-semibold text-foreground">{t(notes[key].key, { count: notes[key].count })}</span> : null}
            </p>
          </div>
          <Switch
            id={`lobby-rule-${key}`}
            checked={settings[key]}
            onCheckedChange={(next) => changeRules({ [key]: next })}
            aria-describedby={`lobby-rule-${key}-desc`}
            className="mt-0.5"
          />
        </div>
      ))}
    </LobbySection>
  )
})
