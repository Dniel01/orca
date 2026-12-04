import React from 'react'
import { PinOff, Settings } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../shared/bot-types'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { BotAvatar } from './BotAvatar'
import { openBotSettings } from './bot-settings-open'
import { openBotFromSidebar } from './BotRow'

/** Pinned bots as pictures above the rest of the list. */
export function BotPinnedStrip({
  entries,
  activeWorkspaceId,
  onOpen
}: {
  entries: readonly { id: string; bot: Bot; home: FolderWorkspace }[]
  activeWorkspaceId: string | null
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const togglePinnedBot = useAppStore((s) => s.togglePinnedBot)
  return (
    <div data-bot-pinned-strip="" className="flex flex-wrap gap-x-1 gap-y-2 px-1 pt-1">
      {entries.map((entry) => {
        const active = activeWorkspaceId === folderWorkspaceKey(entry.home.id)
        return (
          <ContextMenu key={entry.id}>
            <ContextMenuTrigger asChild>
              <button
                type="button"
                data-bot-pinned=""
                className="flex w-14 flex-col items-center gap-1 rounded-md px-0.5 py-1 hover:bg-accent/60"
                onClick={() => openBotFromSidebar(entry.bot, onOpen)}
              >
                <BotAvatar
                  bot={entry.bot}
                  className={cn(
                    'size-10 rounded-lg text-sm ring-1 ring-primary/40',
                    active && 'ring-2 ring-primary'
                  )}
                />
                <span
                  className={cn(
                    'line-clamp-2 w-full text-center text-2xs leading-tight',
                    active ? 'text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {entry.bot.name}
                </span>
              </button>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-52">
              <ContextMenuItem onSelect={() => togglePinnedBot(entry.id)}>
                <PinOff className="size-3.5" />
                {t('auto.components.sidebar.WorktreeContextMenu.697d0f6e1b', 'Unpin')}
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => openBotSettings(entry.bot.id)}>
                <Settings className="size-3.5" />
                {t('bots.row.settings', 'Bot settings…')}
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        )
      })}
    </div>
  )
}
