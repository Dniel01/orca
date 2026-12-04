import React, { useState } from 'react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../shared/bot-types'
import type { BotFolder } from '../../../../shared/bots/bot-folder'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { openBotGroup } from '@/lib/bot-group-catalog'
import { toast } from 'sonner'
import { BotAvatar } from './BotAvatar'
import { openBotFromSidebar } from './BotRow'

type BotEntry = { kind: 'bot'; id: string; bot: Bot; home: FolderWorkspace }
type GroupEntry = { kind: 'group'; id: string; group: BotGroup; home: FolderWorkspace }

/** Classifying folders: a name and how many bots they hold. Open one to see its bots and rooms. */
export function BotFolderList({
  folders,
  entries,
  onOpen,
  onEdit
}: {
  folders: readonly BotFolder[]
  entries: readonly (BotEntry | GroupEntry)[]
  onOpen: () => void
  onEdit: (folder: BotFolder) => void
}): React.JSX.Element {
  const t = useTranslate()
  const deleteBotFolder = useAppStore((s) => s.deleteBotFolder)
  const [openId, setOpenId] = useState<string | null>(null)
  if (folders.length === 0) {
    return (
      <p className="px-3 py-2 text-xs text-muted-foreground">
        {t('bots.folders.empty', 'No groups yet. Create one from +.')}
      </p>
    )
  }
  const bots = new Map(
    entries.flatMap((entry) => (entry.kind === 'bot' ? [[entry.id, entry] as const] : []))
  )
  const rooms = new Map(
    entries.flatMap((entry) => (entry.kind === 'group' ? [[entry.id, entry] as const] : []))
  )
  return (
    <div className="flex flex-col">
      {folders.map((folder) => {
        const members = folder.botIds.flatMap((id) => bots.get(id) ?? [])
        const conversations = folder.conversationIds.flatMap((id) => rooms.get(id) ?? [])
        const open = openId === folder.id
        return (
          <div key={folder.id}>
            <ContextMenu>
              <ContextMenuTrigger asChild>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent/60"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : folder.id)}
                >
                  <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {members.length + conversations.length}
                  </span>
                </button>
              </ContextMenuTrigger>
              <ContextMenuContent className="w-44">
                <ContextMenuItem onSelect={() => onEdit(folder)}>
                  {t('bots.folders.edit', 'Edit group')}
                </ContextMenuItem>
                <ContextMenuItem variant="destructive" onSelect={() => deleteBotFolder(folder.id)}>
                  {t('bots.folders.delete', 'Delete group')}
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
            {open ? (
              <div className="flex flex-col pb-1 pl-3">
                {members.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className="flex items-center gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-accent/60"
                    onClick={() => openBotFromSidebar(entry.bot, onOpen)}
                  >
                    <BotAvatar bot={entry.bot} className="size-5 rounded text-2xs" />
                    <span className="min-w-0 truncate">{entry.bot.name}</span>
                  </button>
                ))}
                {conversations.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={cn(
                      'rounded-md px-2 py-1 text-left text-xs text-muted-foreground hover:bg-accent/60'
                    )}
                    onClick={() => {
                      void openBotGroup(entry.group)
                        .then(onOpen)
                        .catch((error: unknown) => toast.error(String(error)))
                    }}
                  >
                    {entry.group.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
