import React from 'react'
import { Settings } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useBotHostOffline } from '@/lib/bot-host-views'
import type { Bot } from '../../../../shared/bot-types'
import type { BotPreviewSignal } from '../../../../shared/bots/bot-collapsed-preview'
import { BotAvatar } from './BotAvatar'
import { BotFolderSignal } from './BotFolderSignal'
import { openBotFromSidebar } from './BotRow'
import { BotPinMenuItem } from './BotRowContextMenu'
import { BotTeamMenuItems } from './BotTeamMenuItems'
import { openBotSettings } from './bot-settings-open'

/** Pinned bots side by side, each its face over its name. */
export function BotPinnedStrip({
  entries,
  onOpen
}: {
  entries: readonly { id: string; bot: Bot; active: boolean; signal: BotPreviewSignal }[]
  onOpen: () => void
}): React.JSX.Element {
  return (
    <div
      data-bot-pinned-strip=""
      className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1"
    >
      {entries.map(({ id, ...entry }) => (
        <PinnedBot key={id} {...entry} onOpen={onOpen} />
      ))}
    </div>
  )
}

function PinnedBot({
  bot,
  active,
  signal,
  onOpen
}: {
  bot: Bot
  active: boolean
  signal: BotPreviewSignal
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const offline = useBotHostOffline(bot.hostId)
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <button
          type="button"
          data-bot-pinned=""
          title={bot.name}
          aria-current={active ? 'true' : undefined}
          className={cn(
            'flex min-w-0 flex-col items-center gap-1 rounded-md px-0.5 py-1.5 outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring',
            active && 'bg-accent',
            (bot.paused || offline) && 'opacity-60'
          )}
          onClick={() => openBotFromSidebar(bot, onOpen)}
        >
          <span className="relative">
            <BotAvatar bot={bot} className="size-8 rounded-md text-sm" />
            {signal ? (
              <span className="absolute -top-1.5 -right-1.5 rounded-full bg-worktree-sidebar">
                <BotFolderSignal signal={signal} />
              </span>
            ) : null}
          </span>
          <span
            className={cn(
              'w-full truncate text-center text-2xs leading-3.5',
              active ? 'text-foreground' : 'text-muted-foreground'
            )}
          >
            {bot.name}
          </span>
        </button>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <BotPinMenuItem bot={bot} />
        <BotTeamMenuItems bot={bot} offline={offline} />
        <ContextMenuItem onSelect={() => openBotSettings(bot.id)}>
          <Settings className="size-3.5" />
          {t('bots.row.settings', 'Bot settings…')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
