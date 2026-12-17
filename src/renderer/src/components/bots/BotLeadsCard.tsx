import React from 'react'
import { useTranslate } from '@/i18n/use-translate'

/** The card above the Bots list: the leads, then the pinned bots in a row. */
export function BotLeadsCard({
  leads,
  pinned
}: {
  leads: React.ReactNode
  pinned: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <section
      data-bot-leads=""
      aria-label={t('bots.leads.title', 'Leads')}
      className="mb-2 flex shrink-0 flex-col gap-1 rounded-lg border border-worktree-sidebar-border bg-worktree-sidebar-accent/50 p-1"
    >
      {leads}
      {pinned}
    </section>
  )
}
