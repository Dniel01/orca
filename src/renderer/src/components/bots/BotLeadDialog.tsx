import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { updateBot, useHostBots } from '@/lib/bot-catalog'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../shared/bot-types'
import {
  BOT_TEAM_AREA_MAX_LENGTH,
  botLeadDraft,
  botTeamCandidates,
  botTeamChanges
} from '../../../../shared/bots/bot-leads'
import { BotAvatar } from './BotAvatar'
import { closeBotLeadDialog, useBotLeadDialogRequest } from './bot-lead-dialog-open'
import { BotPickFilter, BotPickRow, BotPickRows, FILTER_FROM, filterByName } from './BotPickList'
import { botErrorText } from './bot-presentation'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'

/** The naming dialog a menu asked for, while its bot is still listed. */
export function BotLeadDialogHost({ bots }: { bots: readonly Bot[] }): React.JSX.Element | null {
  const request = useBotLeadDialogRequest()
  const bot = request
    ? bots.find((entry) => entry.id === request.id && entry.hostId === request.hostId)
    : undefined
  return bot ? (
    <BotLeadDialog key={botSidebarEntryKey(bot)} bot={bot} onClose={closeBotLeadDialog} />
  ) : null
}

/** Names a bot lead of an area and picks the bots it coordinates; on a lead, edits both. */
function BotLeadDialog({ bot, onClose }: { bot: Bot; onClose: () => void }): React.JSX.Element {
  const t = useTranslate()
  const bots = useHostBots(bot.hostId)
  const [draft, setDraft] = useState(() => {
    const key = botSidebarEntryKey(bot)
    const folder = useAppStore.getState().botFolders?.find((entry) => entry.botIds.includes(key))
    return botLeadDraft(bot, bots, folder, botSidebarEntryKey, bot.teamArea)
  })
  const [editing] = useState(bot.teamLead === true)
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const candidates = botTeamCandidates(bots, bot.id)
  const leadNames = new Map(
    bots.flatMap((entry) => (entry.teamLead ? [[entry.id, entry.name] as const] : []))
  )
  const area = draft.area.trim()
  const toggle = (id: string): void =>
    setDraft((current) => ({
      ...current,
      memberIds: current.memberIds.includes(id)
        ? current.memberIds.filter((entry) => entry !== id)
        : [...current.memberIds, id]
    }))
  const save = async (): Promise<void> => {
    if (saving || !area) {
      return
    }
    setSaving(true)
    try {
      await updateBot(bot, {
        teamLead: true,
        teamLeadId: null,
        teamArea: area,
        ...(editing ? {} : { hiddenInLeads: false })
      })
      for (const { bot: member, teamLeadId } of botTeamChanges(bots, bot.id, draft.memberIds)) {
        await updateBot(member, { teamLeadId })
      }
      onClose()
    } catch (failure) {
      setError(botErrorText(failure))
      setSaving(false)
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-w-sm sm:max-w-sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex min-w-0 items-center gap-2.5 pr-6">
            <BotAvatar bot={bot} className="size-11 shrink-0 rounded-lg text-lg" />
            <span className="min-w-0 truncate">
              {editing
                ? t('bots.leads.editTitle', '{{name}}, lead', { name: bot.name })
                : t('bots.leads.nameTitle', 'Name {{name}} lead', { name: bot.name })}
            </span>
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="bot-lead-area">{t('bots.leads.area', 'Area it coordinates')}</Label>
          <Input
            id="bot-lead-area"
            value={draft.area}
            maxLength={BOT_TEAM_AREA_MAX_LENGTH}
            placeholder={t('bots.leads.areaPlaceholder', 'For example, Coding')}
            autoFocus
            autoComplete="off"
            onChange={(event) => {
              const { value } = event.target
              setDraft((current) => ({ ...current, area: value }))
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                void save()
              }
            }}
          />
        </div>
        <div className="grid min-h-0 gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label id="bot-lead-team">{t('bots.leads.team', 'Its team')}</Label>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t('bots.groups.picked', '{{count}} picked', { count: draft.memberIds.length })}
            </span>
          </div>
          {candidates.length > FILTER_FROM ? (
            <BotPickFilter value={query} onChange={setQuery} compact />
          ) : null}
          <BotPickRows role="group" labelledBy="bot-lead-team" compact>
            {filterByName(candidates, query, (entry) => entry.name).map((entry) => {
              const on = draft.memberIds.includes(entry.id)
              const other =
                entry.teamLeadId && entry.teamLeadId !== bot.id
                  ? leadNames.get(entry.teamLeadId)
                  : undefined
              return (
                <BotPickRow
                  key={entry.id}
                  role="checkbox"
                  aria-checked={on}
                  disabled={saving}
                  onClick={() => toggle(entry.id)}
                  picture={<BotAvatar bot={entry} className="size-8 rounded-md text-sm" />}
                  name={entry.name}
                  detail={
                    other ? t('bots.leads.withOther', 'Now with {{name}}', { name: other }) : null
                  }
                  on={on}
                  indicator="checkbox"
                />
              )
            })}
          </BotPickRows>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onClose}>
            {t('bots.groups.cancel', 'Cancel')}
          </Button>
          <Button type="button" size="sm" disabled={saving || !area} onClick={() => void save()}>
            {editing ? t('bots.folders.save', 'Save') : t('bots.leads.confirm', 'Name lead')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
