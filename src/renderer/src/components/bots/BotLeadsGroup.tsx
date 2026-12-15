import React from 'react'
import { Crown, SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { updateBot } from '@/lib/bot-catalog'
import type { Bot } from '../../../../shared/bot-types'
import { botErrorMessage } from './bot-presentation'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'

/** The leads' own group, always above the rest of the Bots list; its button picks who shows in it. */
export function BotLeadsGroup({
  leads,
  children
}: {
  /** Every lead, the ones taken out of the group too. */
  leads: readonly Bot[]
  /** The rows of the leads that show. */
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const shown = leads.filter((bot) => !bot.hiddenInLeads).length
  const toggle = (bot: Bot, show: boolean): void => {
    updateBot(bot, { hiddenInLeads: !show }).catch((error: unknown) =>
      toast.error(botErrorMessage(error))
    )
  }
  return (
    <section
      data-bot-leads=""
      aria-label={t('bots.leads.title', 'Leads')}
      className="mb-2 shrink-0 rounded-lg border border-worktree-sidebar-border bg-worktree-sidebar-accent/50 p-1"
    >
      <div className="flex h-6 items-center gap-1.5 pr-0.5 pl-2.25">
        <Crown className="size-3 shrink-0 text-amber-500" aria-hidden />
        <h3 className="text-3xs font-semibold tracking-wider text-muted-foreground uppercase">
          {t('bots.leads.title', 'Leads')}
        </h3>
        {shown < leads.length ? (
          <span className="text-3xs text-muted-foreground tabular-nums">
            {shown}/{leads.length}
          </span>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="ml-auto size-5 text-muted-foreground"
              aria-label={t('bots.leads.choose', 'Choose who shows')}
              title={t('bots.leads.choose', 'Choose who shows')}
            >
              <SlidersHorizontal className="size-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {leads.map((bot) => (
              <DropdownMenuCheckboxItem
                key={botSidebarEntryKey(bot)}
                checked={!bot.hiddenInLeads}
                onCheckedChange={(checked) => toggle(bot, checked === true)}
                onSelect={(event) => event.preventDefault()}
              >
                <span className="min-w-0 truncate">{bot.name}</span>
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {children}
    </section>
  )
}
