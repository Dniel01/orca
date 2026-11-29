import React from 'react'
import { WorktreeSidebarDropIndicator } from '@/components/sidebar/worktree-list/drag/WorktreeSidebarDropIndicator'
import { useTranslate } from '@/i18n/use-translate'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { botGroupMemberBots } from '../../../../shared/bots/bot-sidebar-entries'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { BotSidebarEntry as BotSidebarEntryRow } from '../../../../shared/bots/bot-sidebar-entries'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import type { useFloatingProjectGroupHeaderDrag } from '@/components/sidebar/worktree-list/drag/use-floating-project-group-header-drag'
import { BotSidebarDragFrame, BotSidebarEntry, type BotSidebarEntryDrag } from './BotSidebarEntry'
import { BotGroupPlaceLine } from './BotGroupPlaceLine'
import { BotGroupRow } from './BotGroupRow'
import { BotSidebarDrillListFade } from './BotSidebarDrillListFade'
import { BotSidebarVirtualRows } from './BotSidebarVirtualRows'
import { SidebarBotsEmptyState } from './SidebarBotsEmptyState'
import type { useBotsSidebarReveal } from './bots-sidebar-reveal'

type HeaderDrag = ReturnType<typeof useFloatingProjectGroupHeaderDrag>
type SidebarReveal = ReturnType<typeof useBotsSidebarReveal>

/** The scrollable Bots list: full sidebar rows or an opened group drill. */
export function SidebarBotsListBody({
  listRef,
  collapsed,
  drillInside,
  drillListKey,
  reducedMotion,
  openedGroup,
  openedGroupHome,
  drillEmptyKind,
  activeGroupId,
  activeWorkspaceId,
  listEntries,
  savedEntries,
  entries,
  bots,
  pendingRenameKey,
  setPendingRenameKey,
  reveal,
  draggable,
  drag,
  onOpenBot,
  leaveGroup,
  setEditingGroup,
  deleteGroup,
  enterGroup,
  openNewBot
}: {
  listRef: React.RefObject<HTMLDivElement | null>
  collapsed: boolean
  drillInside: boolean
  drillListKey: string
  reducedMotion: boolean
  openedGroup: BotGroup | null
  openedGroupHome: FolderWorkspace | null
  drillEmptyKind: 'empty' | 'pausedHidden' | null
  activeGroupId: string | null
  activeWorkspaceId: string | null
  listEntries: BotSidebarEntryRow<Bot, BotGroup, FolderWorkspace>[]
  savedEntries: BotSidebarEntryRow<Bot, BotGroup, FolderWorkspace>[]
  entries: BotSidebarEntryRow<Bot, BotGroup, FolderWorkspace>[]
  bots: readonly Bot[]
  pendingRenameKey: string | null
  setPendingRenameKey: React.Dispatch<React.SetStateAction<string | null>>
  reveal: SidebarReveal
  draggable: boolean
  drag: HeaderDrag
  onOpenBot: () => void
  leaveGroup: () => void
  setEditingGroup: (group: BotGroup | 'new' | null) => void
  deleteGroup: (group: BotGroup) => Promise<void>
  enterGroup: (group: BotGroup) => void
  openNewBot: () => void
}): React.JSX.Element | null {
  const t = useTranslate()

  if (drillInside && openedGroup && openedGroupHome) {
    return collapsed ? null : (
      <BotSidebarDrillListFade listKey={drillListKey} reducedMotion={reducedMotion}>
        <BotGroupPlaceLine
          group={openedGroup}
          home={openedGroupHome}
          isRoomActive={activeGroupId === openedGroup.id}
          onBack={leaveGroup}
          onOpenRoom={onOpenBot}
          onManageMembers={() => setEditingGroup(openedGroup)}
          onDelete={() => void deleteGroup(openedGroup)}
        />
        {drillEmptyKind ? (
          <div className="px-4 text-xs text-muted-foreground">
            {drillEmptyKind === 'pausedHidden'
              ? t('bots.groups.pausedHidden', 'Paused bots in this group are hidden.')
              : t('bots.groups.empty', 'No bots in this group')}
          </div>
        ) : (
          <BotSidebarVirtualRows
            entries={listEntries}
            listRef={listRef}
            draggingId={null}
            revealId={pendingRenameKey ?? reveal.request?.target.entryKey}
            renderEntry={(entry) => (
              <BotSidebarEntry
                bot={entry.bot}
                home={entry.home}
                isActive={activeWorkspaceId === folderWorkspaceKey(entry.home.id)}
                onOpen={onOpenBot}
                beginRename={pendingRenameKey === entry.id}
                onBeginRenameConsumed={() =>
                  setPendingRenameKey((current) => (current === entry.id ? null : current))
                }
              />
            )}
          />
        )}
      </BotSidebarDrillListFade>
    )
  }

  if (savedEntries.length > 0 && entries.length === 0) {
    return collapsed ? null : (
      <div className="px-4 text-xs text-muted-foreground">
        {t('bots.options.allHidden', 'All bots are paused and hidden.')}
      </div>
    )
  }

  if (entries.length === 0) {
    return collapsed ? null : <SidebarBotsEmptyState onNewBot={openNewBot} />
  }

  return collapsed ? null : (
    <BotSidebarDrillListFade listKey={drillListKey} reducedMotion={reducedMotion}>
      <BotSidebarVirtualRows
        entries={listEntries}
        listRef={listRef}
        draggingId={drag.state.draggingGroupId}
        revealId={pendingRenameKey ?? reveal.request?.target.entryKey}
        renderEntry={(entry, index) => {
          const entryDrag: BotSidebarEntryDrag | undefined = draggable
            ? {
                index,
                dragging: drag.state.draggingGroupId === entry.id,
                settling: drag.state.draggingGroupId !== null,
                offset: drag.state.previewOffsetsById?.get(entry.id) ?? 0,
                onPointerDown: (event) => drag.onHandlePointerDown(event, entry.id)
              }
            : undefined
          return entry.kind === 'group' ? (
            <BotSidebarDragFrame id={entry.id} drag={entryDrag}>
              <BotGroupRow
                group={entry.group}
                home={entry.home}
                members={botGroupMemberBots(entry.group, bots)}
                isActive={activeGroupId === entry.group.id}
                onOpen={onOpenBot}
                onEnter={() => enterGroup(entry.group)}
                onManageMembers={() => setEditingGroup(entry.group)}
                onDelete={() => void deleteGroup(entry.group)}
                dragHandle={draggable}
              />
            </BotSidebarDragFrame>
          ) : (
            <BotSidebarEntry
              bot={entry.bot}
              home={entry.home}
              isActive={activeWorkspaceId === folderWorkspaceKey(entry.home.id)}
              onOpen={onOpenBot}
              drag={entryDrag}
              beginRename={pendingRenameKey === entry.id}
              onBeginRenameConsumed={() =>
                setPendingRenameKey((current) => (current === entry.id ? null : current))
              }
            />
          )
        }}
      />
      {drag.state.draggingGroupId !== null && drag.state.dropIndicatorY !== null ? (
        <WorktreeSidebarDropIndicator y={drag.state.dropIndicatorY} />
      ) : null}
    </BotSidebarDrillListFade>
  )
}
