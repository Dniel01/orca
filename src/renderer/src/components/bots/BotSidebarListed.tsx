import React from 'react'
import { WorktreeSidebarDropIndicator } from '@/components/sidebar/worktree-list/drag/WorktreeSidebarDropIndicator'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import type { BotFolder } from '../../../../shared/bots/bot-folder'
import type { BotSidebarListBy } from '../../../../shared/bots/bot-sidebar-view'
import type { BotSidebarEntry } from '../../../../shared/bots/bot-sidebar-entries'
import { botGroupMemberBots } from '../../../../shared/bots/bot-sidebar-entries'
import type { BotPreviewSignal } from '../../../../shared/bots/bot-collapsed-preview'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { BotConversationFolderMenu } from './BotConversationFolderMenu'
import { BotFolderList } from './BotFolderList'
import { BotGroupRow } from './BotGroupRow'
import { BotLeadsCard } from './BotLeadsCard'
import { BotPinnedStrip } from './BotPinnedStrip'
import {
  BotSidebarDragFrame,
  BotSidebarEntry as BotSidebarBot,
  type BotSidebarEntryDrag
} from './BotSidebarEntry'
import type { BotSidebarRowSelection } from './BotSidebarRow'
import { BotSidebarVirtualRows } from './BotSidebarVirtualRows'
import type { BotWindowEntryWorkersHandler } from './bot-window-scope'
import { BOT_LEADS_DRAG_BUCKET } from './use-bot-sidebar-reorder'

type Entry = BotSidebarEntry<Bot, BotGroup, FolderWorkspace>

type ListDrag = {
  state: {
    draggingGroupId: string | null
    dropIndicatorY: number | null
  }
  /** Absent while a drag can only leave for another window. */
  offsets?: ReadonlyMap<string, number>
  onHandlePointerDown: (event: React.PointerEvent<HTMLElement>, id: string) => void
}

/** Pinned pictures, the line under them, then bots, folders, or group conversations. */
export function BotSidebarListed({
  listBy,
  leads,
  leadsDraggable,
  windowDrag,
  pinnedBots,
  rest,
  savedEntries,
  rankedIds,
  signals,
  foldersDraggable,
  getScrollContainer,
  folders,
  bots,
  activeGroupId,
  isActiveHome,
  previewId,
  draggable,
  drag,
  revealId,
  pendingRenameKey,
  selectionForEntry,
  alwaysExpanded,
  ignoreSleepingWorkers,
  onShortcutWorkersChange,
  onOpen,
  onEditFolder,
  onManageGroup,
  onDeleteGroup,
  onBeginRenameConsumed
}: {
  listBy: BotSidebarListBy
  /** The leads above the list. */
  leads: readonly Extract<Entry, { kind: 'bot' }>[]
  leadsDraggable: boolean
  /** A bot can be dragged out to a window of its own, whatever the order. */
  windowDrag: boolean
  pinnedBots: readonly Extract<Entry, { kind: 'bot' }>[]
  rest: readonly Entry[]
  savedEntries: readonly Entry[]
  /** Sort's own order, and what each bot has for its owner: folders list their bots by them. */
  rankedIds: readonly string[]
  signals: ReadonlyMap<string, BotPreviewSignal>
  foldersDraggable: boolean
  getScrollContainer: () => HTMLElement | null
  folders: readonly BotFolder[]
  bots: readonly Bot[]
  activeGroupId: string | null
  /** Whether a bot's home is the open one; a held Previous/Next key previews another row instead. */
  isActiveHome: (bot: Bot, homeId: string) => boolean
  previewId?: string
  draggable: boolean
  drag: ListDrag
  revealId: string | undefined
  pendingRenameKey: string | null
  selectionForEntry: (entry: Entry) => BotSidebarRowSelection | undefined
  /** A popped-out window's only bot stays open. */
  alwaysExpanded: boolean
  ignoreSleepingWorkers: boolean
  onShortcutWorkersChange?: BotWindowEntryWorkersHandler
  onOpen: () => void
  onEditFolder: (folder: BotFolder) => void
  onManageGroup: (group: BotGroup) => void
  onDeleteGroup: (group: BotGroup) => void
  onBeginRenameConsumed: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const dragOf = (id: string, index: number, bucket?: string): BotSidebarEntryDrag => ({
    index,
    bucket,
    dragging: drag.state.draggingGroupId === id,
    settling: drag.state.draggingGroupId !== null,
    offset: drag.offsets?.get(id) ?? 0,
    onPointerDown: (event) => drag.onHandlePointerDown(event, id)
  })
  const hasTop = leads.length > 0 || pinnedBots.length > 0
  return (
    <>
      {hasTop ? (
        <BotLeadsCard
          leads={
            leads.length > 0
              ? leads.map((entry, index) => (
                  <BotSidebarBot
                    key={entry.id}
                    bot={entry.bot}
                    home={entry.home}
                    isActive={isActiveHome(entry.bot, entry.home.id)}
                    onOpen={onOpen}
                    drag={
                      leadsDraggable || windowDrag
                        ? dragOf(entry.id, index, BOT_LEADS_DRAG_BUCKET)
                        : undefined
                    }
                    beginRename={pendingRenameKey === entry.id}
                    onBeginRenameConsumed={() => onBeginRenameConsumed(entry.id)}
                    selection={selectionForEntry(entry)}
                    asLead={{ signal: signals.get(entry.id) ?? null }}
                  />
                ))
              : null
          }
          pinned={
            pinnedBots.length > 0 ? (
              <BotPinnedStrip
                entries={pinnedBots.map(({ id, bot, home }) => ({
                  id,
                  bot,
                  active: isActiveHome(bot, home.id),
                  signal: signals.get(id) ?? null
                }))}
                onOpen={onOpen}
              />
            ) : null
          }
        />
      ) : null}
      {listBy === 'folders' ? (
        <BotFolderList
          folders={folders}
          entries={savedEntries}
          ranked={rankedIds}
          signals={signals}
          draggable={foldersDraggable}
          getScrollContainer={getScrollContainer}
          onOpen={onOpen}
          onEdit={onEditFolder}
        />
      ) : rest.length === 0 ? (
        listBy === 'conversations' ? (
          <p className="px-3 py-2 text-xs text-muted-foreground">
            {t('bots.folders.noConversations', 'No group conversations yet.')}
          </p>
        ) : null
      ) : (
        <BotSidebarVirtualRows
          entries={rest}
          draggingId={drag.state.draggingGroupId}
          revealId={revealId}
          previewId={previewId}
          renderEntry={(entry, index) => {
            const entryDrag =
              draggable || (windowDrag && entry.kind === 'bot')
                ? dragOf(entry.id, index)
                : undefined
            const entrySelection = selectionForEntry(entry)
            return entry.kind === 'group' ? (
              <BotSidebarDragFrame id={entry.id} drag={entryDrag}>
                <BotGroupRow
                  group={entry.group}
                  home={entry.home}
                  members={botGroupMemberBots(entry.group, bots)}
                  isActive={activeGroupId === entry.group.id}
                  onOpen={onOpen}
                  onManageMembers={() => onManageGroup(entry.group)}
                  onDelete={() => onDeleteGroup(entry.group)}
                  dragHandle={draggable}
                  beginRename={pendingRenameKey === entry.id}
                  onBeginRenameConsumed={() => onBeginRenameConsumed(entry.id)}
                  selection={entrySelection}
                  folderMenu={<BotConversationFolderMenu conversationId={entry.id} />}
                />
              </BotSidebarDragFrame>
            ) : (
              <BotSidebarBot
                bot={entry.bot}
                home={entry.home}
                isActive={isActiveHome(entry.bot, entry.home.id)}
                onOpen={onOpen}
                drag={entryDrag}
                alwaysExpanded={alwaysExpanded}
                ignoreSleepingWorkers={ignoreSleepingWorkers}
                onShortcutWorkersChange={onShortcutWorkersChange}
                beginRename={pendingRenameKey === entry.id}
                onBeginRenameConsumed={() => onBeginRenameConsumed(entry.id)}
                selection={entrySelection}
              />
            )
          }}
        />
      )}
      {drag.state.draggingGroupId !== null && drag.state.dropIndicatorY !== null ? (
        <WorktreeSidebarDropIndicator y={drag.state.dropIndicatorY} />
      ) : null}
    </>
  )
}
