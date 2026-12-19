import React from 'react'
import { Crown, Eye, EyeOff, Users } from 'lucide-react'
import { toast } from 'sonner'
import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { updateBot, useHostBots } from '@/lib/bot-catalog'
import type { Bot } from '../../../../shared/bot-types'
import { isDirectorBot } from '../../../../shared/bots/bot-leads'
import { openBotLeadDialog } from './bot-lead-dialog-open'
import { botErrorMessage } from './bot-presentation'

function CeoMenuItem({
  bot,
  offline,
  hostBots,
  save
}: {
  bot: Bot
  offline: boolean
  hostBots: readonly Bot[]
  save: (updates: Parameters<typeof updateBot>[1]) => void
}): React.JSX.Element {
  const t = useTranslate()
  const ceo = isDirectorBot(bot, hostBots)
  return (
    <ContextMenuItem disabled={offline} onSelect={() => save({ ceo: !ceo })}>
      <Crown className="size-3.5" />
      {ceo ? t('bots.row.unmakeCeo', 'Remove as CEO') : t('bots.row.makeCeo', 'Make CEO')}
    </ContextMenuItem>
  )
}

/** NeXus teams: name the bot a lead, edit its area and team, or put it in a lead's team. */
export function BotTeamMenuItems({
  bot,
  offline
}: {
  bot: Bot
  offline: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const hostBots = useHostBots(bot.hostId)
  const leads = hostBots.filter((entry) => entry.teamLead && entry.id !== bot.id)
  const save = (updates: Parameters<typeof updateBot>[1]): void => {
    updateBot(bot, updates).catch((error: unknown) => toast.error(botErrorMessage(error)))
  }
  const ceoItem = <CeoMenuItem bot={bot} offline={offline} hostBots={hostBots} save={save} />
  if (bot.teamLead) {
    return (
      <>
        {ceoItem}
        <ContextMenuItem disabled={offline} onSelect={() => openBotLeadDialog(bot)}>
          <Crown className="size-3.5" />
          {t('bots.leads.edit', 'Area and team…')}
        </ContextMenuItem>
        <ContextMenuItem
          disabled={offline}
          onSelect={() => save({ hiddenInLeads: !bot.hiddenInLeads })}
        >
          {bot.hiddenInLeads ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
          {bot.hiddenInLeads
            ? t('bots.leads.show', 'Show in Leads')
            : t('bots.leads.hide', 'Hide from Leads')}
        </ContextMenuItem>
        <ContextMenuItem disabled={offline} onSelect={() => save({ teamLead: false })}>
          <Users className="size-3.5" />
          {t('bots.row.unmakeLead', 'Stop leading a team')}
        </ContextMenuItem>
      </>
    )
  }
  return (
    <>
      {ceoItem}
      <ContextMenuItem disabled={offline} onSelect={() => openBotLeadDialog(bot)}>
        <Crown className="size-3.5" />
        {t('bots.leads.name', 'Name as lead…')}
      </ContextMenuItem>
      {leads.length > 0 && !isDirectorBot(bot, hostBots) ? (
        <ContextMenuSub>
          <ContextMenuSubTrigger disabled={offline}>
            <Users className="size-3.5" />
            {t('bots.row.team', 'Team')}
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-48">
            {leads.map((lead) => (
              <ContextMenuItem key={lead.id} onSelect={() => save({ teamLeadId: lead.id })}>
                <span className="min-w-0 flex-1 truncate">{lead.name}</span>
                {bot.teamLeadId === lead.id ? (
                  <span className="text-2xs text-muted-foreground">
                    {t('bots.row.teamCurrent', 'current')}
                  </span>
                ) : null}
              </ContextMenuItem>
            ))}
            {bot.teamLeadId ? (
              <>
                <ContextMenuSeparator />
                <ContextMenuItem onSelect={() => save({ teamLeadId: null })}>
                  {t('bots.row.teamNone', 'No team')}
                </ContextMenuItem>
              </>
            ) : null}
          </ContextMenuSubContent>
        </ContextMenuSub>
      ) : null}
    </>
  )
}
