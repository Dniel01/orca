import React from 'react'
import { Crown, Settings } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useBotHostOffline } from '@/lib/bot-host-views'
import type { Bot } from '../../../../shared/bot-types'
import type { BotPreviewSignal } from '../../../../shared/bots/bot-collapsed-preview'
import { BotAvatar } from './BotAvatar'
import { openBotFromSidebar } from './BotRow'
import { BotTeamMenuItems } from './BotTeamMenuItems'
import { openBotSettings } from './bot-settings-open'

/** Enter or Space on a row that is not a button, since a button can't start a drag. */
export function pressOnKey(press: () => void): (event: React.KeyboardEvent<HTMLElement>) => void {
  return (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!event.repeat) {
        press()
      }
    }
  }
}

/** What a bot has for its owner, so one that never moves still says it answered. */
export function BotFolderSignal({
  signal
}: {
  signal: BotPreviewSignal
}): React.JSX.Element | null {
  const t = useTranslate()
  if (signal === null) {
    return null
  }
  if (signal === 'working') {
    return (
      <span
        role="img"
        aria-label={t('sidebar.cardSlot.working', 'Working')}
        className="flex size-4 shrink-0 items-center justify-center"
      >
        <AgentWorkingSpinner size={12} />
      </span>
    )
  }
  const label =
    signal === 'attention'
      ? t('sidebar.cardSlot.needsYou', 'Needs you')
      : t('bots.chats.unread', 'Unread')
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="flex size-4 shrink-0 items-center justify-center"
    >
      <span
        className={cn(
          'block size-2 rounded-full',
          signal === 'attention' ? 'bg-agent-question' : 'bg-primary'
        )}
      />
    </span>
  )
}

/** One bot of an open folder. */
export function BotFolderMember({
  bot,
  signal,
  dragHandle,
  onOpen
}: {
  bot: Bot
  signal: BotPreviewSignal
  dragHandle: boolean
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const offline = useBotHostOffline(bot.hostId)
  const open = (): void => void openBotFromSidebar(bot, onOpen)
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          role="button"
          tabIndex={0}
          data-bot-folder-member=""
          data-project-group-header-drag-handle={dragHandle ? '' : undefined}
          className="flex cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1 text-left text-sm font-medium outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
          onClick={(event) => {
            if (event.detail <= 1) {
              open()
            }
          }}
          onKeyDown={pressOnKey(open)}
        >
          <BotAvatar bot={bot} className="size-8 rounded-md text-sm" />
          <span className="min-w-0 truncate">{bot.name}</span>
          {bot.teamLead ? (
            <Crown
              className="size-3 shrink-0 text-amber-500"
              aria-label={t('bots.row.teamLeadMark', 'Team lead')}
            />
          ) : null}
          <span className="ml-auto flex shrink-0">
            <BotFolderSignal signal={signal} />
          </span>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <BotTeamMenuItems bot={bot} offline={offline} />
        <ContextMenuItem onSelect={() => openBotSettings(bot.id)}>
          <Settings className="size-3.5" />
          {t('bots.row.settings', 'Bot settings…')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
