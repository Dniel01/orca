import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'

export type BotTopEntry = { id: string; bot: Bot; home: FolderWorkspace }

/** Above the Bots list: each lead with the pinned bots of its team under it, then the other pinned bots. */
export function BotLeadsAndPins({
  leads,
  pinned,
  renderLead,
  renderPinned
}: {
  leads: readonly BotTopEntry[]
  pinned: readonly BotTopEntry[]
  renderLead: (entry: BotTopEntry, index: number, pins: React.ReactNode) => React.ReactNode
  renderPinned: (entry: BotTopEntry) => React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const isUnder = ({ bot }: BotTopEntry, lead: BotTopEntry): boolean =>
    bot.teamLeadId === lead.bot.id && bot.hostId === lead.bot.hostId
  const loose = pinned.filter((entry) => !leads.some((lead) => isUnder(entry, lead)))
  return (
    <section
      data-bot-leads=""
      aria-label={t('bots.leads.title', 'Leads')}
      className="flex shrink-0 flex-col gap-1"
    >
      {leads.map((lead, index) => {
        const team = pinned.filter((entry) => isUnder(entry, lead))
        return renderLead(
          lead,
          index,
          team.length > 0 ? (
            <div className="flex flex-col pl-5">{team.map(renderPinned)}</div>
          ) : null
        )
      })}
      {loose.length > 0 ? <div className="flex flex-col">{loose.map(renderPinned)}</div> : null}
    </section>
  )
}
