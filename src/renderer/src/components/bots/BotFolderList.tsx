import React, { useState } from 'react'
import { Crown } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../shared/bot-types'
import { botFolderListedBots, type BotFolder } from '../../../../shared/bots/bot-folder'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { openBotGroup } from '@/lib/bot-group-catalog'
import { toast } from 'sonner'
import { BotAvatar } from './BotAvatar'
import { BotFolderMember, pressOnKey } from './BotFolderMember'
import { BotFolderSignal } from './BotFolderSignal'
import { BotSidebarDragFrame } from './BotSidebarEntry'
import { openBotLeadDialog } from './bot-lead-dialog-open'
import { useBotFolderDrag } from './use-bot-folder-drag'
import { WorktreeSidebarDropIndicator } from '@/components/sidebar/worktree-list/drag/WorktreeSidebarDropIndicator'
import { splitListedLeads } from '../../../../shared/bots/bot-leads'
import {
  botPreviewSignalPriority,
  type BotPreviewSignal
} from '../../../../shared/bots/bot-collapsed-preview'

type BotEntry = { kind: 'bot'; id: string; bot: Bot; home: FolderWorkspace }
type GroupEntry = { kind: 'group'; id: string; group: BotGroup; home: FolderWorkspace }

/** Classifying folders: a name and how many bots they hold. Open one to see its bots and rooms. */
export function BotFolderList({
  folders,
  entries,
  ranked,
  signals,
  draggable,
  getScrollContainer,
  onOpen,
  onEdit
}: {
  folders: readonly BotFolder[]
  entries: readonly (BotEntry | GroupEntry)[]
  /** Every listed bot's id as Sort orders them. */
  ranked: readonly string[]
  /** What each bot has for its owner, by entry id. */
  signals: ReadonlyMap<string, BotPreviewSignal>
  /** Sort is Custom: folders and their bots move where the owner drags them. */
  draggable: boolean
  getScrollContainer: () => HTMLElement | null
  onOpen: () => void
  onEdit: (folder: BotFolder) => void
}): React.JSX.Element {
  const t = useTranslate()
  const deleteBotFolder = useAppStore((s) => s.deleteBotFolder)
  const sortBy = useAppStore((s) => s.botSidebarView.sortBy)
  const [openId, setOpenId] = useState<string | null>(null)
  const bots = new Map(
    entries.flatMap((entry) => (entry.kind === 'bot' ? [[entry.id, entry] as const] : []))
  )
  const rooms = new Map(
    entries.flatMap((entry) => (entry.kind === 'group' ? [[entry.id, entry] as const] : []))
  )
  const rows = folders.map((folder) => ({
    folder,
    members: botFolderListedBots(folder, bots, sortBy, ranked)
  }))
  const drag = useBotFolderDrag(
    rows.map(({ folder, members }) => ({ id: folder.id, botIds: members.map(({ id }) => id) })),
    getScrollContainer
  )
  if (folders.length === 0) {
    return (
      <p className="px-3 py-2 text-xs text-muted-foreground">
        {t('bots.folders.empty', 'No groups yet. Create one from +.')}
      </p>
    )
  }
  return (
    <div className="flex flex-col">
      {rows.map(({ folder, members }, index) => {
        const { leads, others } = splitListedLeads(members, (entry) => entry.bot.teamLead === true)
        const conversations = folder.conversationIds.flatMap((id) => rooms.get(id) ?? [])
        const open = openId === folder.id
        const toggle = (): void => setOpenId(open ? null : folder.id)
        const foldersDrag = draggable && folders.length > 1
        const membersDrag = draggable && members.length > 1
        return (
          <BotSidebarDragFrame
            key={folder.id}
            id={folder.id}
            drag={foldersDrag ? drag.folderDrag(folder.id, index) : undefined}
          >
            <ContextMenu>
              <ContextMenuTrigger asChild>
                <div
                  role="button"
                  tabIndex={0}
                  data-bot-folder=""
                  data-project-group-header-drag-handle={foldersDrag ? '' : undefined}
                  className="flex w-full cursor-pointer select-none items-center gap-3 rounded-md px-2 py-1.5 text-left text-[13px] outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-worktree-sidebar-ring"
                  aria-expanded={open}
                  onClick={toggle}
                  onKeyDown={pressOnKey(toggle)}
                >
                  <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                  {leads.length > 0 ? (
                    <span className="flex max-w-1/2 min-w-0 items-center gap-1 text-2xs text-muted-foreground">
                      <Crown
                        className="size-3 shrink-0 text-amber-500"
                        aria-label={t('bots.row.teamLeadMark', 'Team lead')}
                      />
                      <span className="truncate">
                        {leads.map(({ bot }) => bot.name).join(', ')}
                      </span>
                    </span>
                  ) : null}
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                    {/* Closed, it says what its most urgent bot would. */}
                    {open ? null : (
                      <BotFolderSignal
                        signal={mostUrgent(members.map(({ id }) => signals.get(id)))}
                      />
                    )}
                    {members.length + conversations.length}
                  </span>
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent className="w-44">
                {others.length > 0 ? (
                  <ContextMenuSub>
                    <ContextMenuSubTrigger>
                      {t('bots.leads.nameInFolder', 'Name a lead')}
                    </ContextMenuSubTrigger>
                    <ContextMenuSubContent className="max-h-80 w-48 overflow-y-auto scrollbar-sleek">
                      {others.map(({ id, bot }) => (
                        <ContextMenuItem key={id} onSelect={() => openBotLeadDialog(bot)}>
                          <BotAvatar bot={bot} className="size-5 rounded text-2xs" />
                          <span className="min-w-0 truncate">{bot.name}</span>
                        </ContextMenuItem>
                      ))}
                    </ContextMenuSubContent>
                  </ContextMenuSub>
                ) : null}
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
                {members.map((entry, memberIndex) => (
                  <BotSidebarDragFrame
                    key={entry.id}
                    id={`${folder.id}|${entry.id}`}
                    drag={
                      membersDrag ? drag.memberDrag(folder.id, entry.id, memberIndex) : undefined
                    }
                  >
                    <BotFolderMember
                      bot={entry.bot}
                      signal={signals.get(entry.id) ?? null}
                      dragHandle={membersDrag}
                      onOpen={onOpen}
                    />
                  </BotSidebarDragFrame>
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
          </BotSidebarDragFrame>
        )
      })}
      {drag.dropIndicatorY === null ? null : (
        <WorktreeSidebarDropIndicator y={drag.dropIndicatorY} />
      )}
    </div>
  )
}

function mostUrgent(signals: readonly (BotPreviewSignal | undefined)[]): BotPreviewSignal {
  return signals.reduce<BotPreviewSignal>(
    (top, signal = null) =>
      botPreviewSignalPriority(signal) < botPreviewSignalPriority(top) ? signal : top,
    null
  )
}
