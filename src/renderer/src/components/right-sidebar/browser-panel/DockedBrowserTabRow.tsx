import React, { useState } from 'react'
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import { SortableContext, horizontalListSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { useAppStore } from '@/store/index'
import { useShallow } from '@/store/shallow'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { appStoreActions } from '@/store/actions'
import { Input } from '@/components/ui/input'
import type {
  BrowserWorkspace,
  DockedBrowserTabGroup
} from '../../../../../shared/browser/workspaces/browser-workspace-types'
import {
  dockedBrowserTabsOf,
  resolveActiveDockedBrowserTabId
} from '@/store/slices/browser/docking/right-sidebar-browser-dock'
import {
  DOCKED_TAB_GROUP_COLORS,
  dockedTabStripItems
} from '@/store/slices/browser/docking/docked-tab-arrangement'
import { BrowserFavicon } from '../../browser-pane/describe-page/browser-favicon'
import { getBrowserTabLabel } from '../../tab-bar/browser-tabs/browser-tab-label'
import { TabColorPickerRow } from '../../tab-bar/terminal-tabs/TabColorPickerRow'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'

// NeXus: the Browser panel's tab row. Tabs drag to reorder; right-click groups them, Chrome-style.

function newGroupId(): string {
  return createNonSecureContextUuid()
}

function DockedTabContextMenu({
  worktreeId,
  tab,
  groups
}: {
  worktreeId: string
  tab: BrowserWorkspace
  groups: DockedBrowserTabGroup[]
}): React.JSX.Element {
  const t = useTranslate()
  const arrange = appStoreActions.arrangeSidebarBrowserTabs
  const otherGroups = groups.filter((group) => group.id !== tab.dockGroup?.id)
  return (
    <ContextMenuContent>
      <ContextMenuItem
        onSelect={() =>
          arrange(worktreeId, {
            kind: 'add-to-group',
            tabId: tab.id,
            groupId: null,
            newGroupId: newGroupId()
          })
        }
      >
        {t('browser.sidebarPanel.groupNew', 'Add to new group')}
      </ContextMenuItem>
      {otherGroups.length > 0 ? (
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            {t('browser.sidebarPanel.groupAddTo', 'Add to group')}
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            {otherGroups.map((group) => (
              <ContextMenuItem
                key={group.id}
                onSelect={() =>
                  arrange(worktreeId, { kind: 'add-to-group', tabId: tab.id, groupId: group.id })
                }
              >
                <span className="size-2 rounded-full" style={{ backgroundColor: group.color }} />
                {group.name || t('browser.sidebarPanel.groupUnnamed', 'Unnamed group')}
              </ContextMenuItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>
      ) : null}
      {tab.dockGroup ? (
        <ContextMenuItem
          onSelect={() => arrange(worktreeId, { kind: 'remove-from-group', tabId: tab.id })}
        >
          {t('browser.sidebarPanel.groupRemove', 'Remove from group')}
        </ContextMenuItem>
      ) : null}
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => appStoreActions.closeBrowserTab(tab.id)}>
        {t('browser.sidebarPanel.closeTab', 'Close tab')}
      </ContextMenuItem>
    </ContextMenuContent>
  )
}

function DockedTab({
  worktreeId,
  tab,
  active,
  groups
}: {
  worktreeId: string
  tab: BrowserWorkspace
  active: boolean
  groups: DockedBrowserTabGroup[]
}): React.JSX.Element {
  const t = useTranslate()
  const { setNodeRef, listeners, attributes, transform, transition, isDragging } = useSortable({
    id: tab.id
  })
  const label = getBrowserTabLabel(tab, t)
  const closeLabel = t('browser.sidebarPanel.closeTab', 'Close tab')
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={setNodeRef}
          {...attributes}
          {...listeners}
          role="tab"
          aria-selected={active}
          tabIndex={0}
          title={label}
          style={{
            transform: transform ? `translate3d(${transform.x}px, 0, 0)` : undefined,
            transition,
            zIndex: isDragging ? 1 : undefined
          }}
          onClick={() => appStoreActions.selectDockedBrowserTab(worktreeId, tab.id)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              appStoreActions.selectDockedBrowserTab(worktreeId, tab.id)
            }
          }}
          onAuxClick={(event) => {
            if (event.button === 1) {
              appStoreActions.closeBrowserTab(tab.id)
            }
          }}
          className={cn(
            'group relative flex h-7 min-w-[72px] max-w-[180px] flex-1 basis-0 cursor-default items-center gap-1.5 rounded-md pl-2 pr-1 text-[12px] outline-none focus-visible:ring-1 focus-visible:ring-ring',
            active
              ? 'bg-accent text-foreground'
              : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
          )}
        >
          {tab.dockGroup ? (
            <span
              aria-hidden
              className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full"
              style={{ backgroundColor: tab.dockGroup.color }}
            />
          ) : null}
          <BrowserFavicon
            faviconUrl={tab.faviconUrl}
            loading={tab.loading}
            className="size-3.5 shrink-0"
          />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <button
            type="button"
            aria-label={closeLabel}
            title={closeLabel}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation()
              appStoreActions.closeBrowserTab(tab.id)
            }}
            className={cn(
              'flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground',
              active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
            )}
          >
            <X className="size-3" />
          </button>
        </div>
      </ContextMenuTrigger>
      <DockedTabContextMenu worktreeId={worktreeId} tab={tab} groups={groups} />
    </ContextMenu>
  )
}

function DockedGroupChip({
  worktreeId,
  group,
  tabs
}: {
  worktreeId: string
  group: DockedBrowserTabGroup
  tabs: BrowserWorkspace[]
}): React.JSX.Element {
  const t = useTranslate()
  const [renaming, setRenaming] = useState(false)
  const arrange = appStoreActions.arrangeSidebarBrowserTabs
  const update = (patch: Partial<Pick<DockedBrowserTabGroup, 'name' | 'color' | 'collapsed'>>) =>
    arrange(worktreeId, { kind: 'update-group', groupId: group.id, patch })
  const Chevron = group.collapsed ? ChevronRight : ChevronDown
  if (renaming) {
    return (
      <Input
        autoFocus
        density="compact"
        defaultValue={group.name}
        placeholder={t('browser.sidebarPanel.groupNamePlaceholder', 'Group name')}
        aria-label={t('browser.sidebarPanel.groupNamePlaceholder', 'Group name')}
        onBlur={(event) => {
          update({ name: event.currentTarget.value.trim() })
          setRenaming(false)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur()
          } else if (event.key === 'Escape') {
            setRenaming(false)
          }
        }}
        className="h-6 w-28 shrink-0 text-[12px]"
      />
    )
  }
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <button
          type="button"
          aria-expanded={!group.collapsed}
          title={t('browser.sidebarPanel.groupToggle', 'Collapse or expand the group')}
          onClick={() => update({ collapsed: !group.collapsed })}
          onDoubleClick={() => setRenaming(true)}
          style={{ backgroundColor: group.color }}
          className="flex h-6 max-w-[120px] shrink-0 items-center gap-0.5 rounded-md px-1.5 text-[11px] font-medium text-black"
        >
          <Chevron className="size-3 shrink-0" />
          {group.name ? <span className="truncate">{group.name}</span> : null}
          {group.collapsed ? <span className="tabular-nums">{tabs.length}</span> : null}
        </button>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => setRenaming(true)}>
          {t('browser.sidebarPanel.groupRename', 'Rename group')}
        </ContextMenuItem>
        <TabColorPickerRow
          selectedColor={group.color}
          onSelectColor={(color) => update({ color: color ?? DOCKED_TAB_GROUP_COLORS.at(-1)! })}
        />
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() => arrange(worktreeId, { kind: 'ungroup', groupId: group.id })}
        >
          {t('browser.sidebarPanel.groupUngroup', 'Ungroup')}
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() => {
            for (const tab of tabs) {
              appStoreActions.closeBrowserTab(tab.id)
            }
          }}
        >
          {t('browser.sidebarPanel.groupClose', 'Close group')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

export function DockedBrowserTabRow({
  worktreeId,
  onNewTab
}: {
  worktreeId: string
  onNewTab: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { tabs, activeId } = useAppStore(
    useShallow((s) => ({
      tabs: dockedBrowserTabsOf(s.browserTabsByWorktree[worktreeId]),
      activeId: resolveActiveDockedBrowserTabId(s, worktreeId)
    }))
  )
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const items = dockedTabStripItems(tabs)
  const groups = items.flatMap((item) => (item.kind === 'group' ? [item.group] : []))
  // A collapsed group still shows its active tab, so the page on screen always has a tab.
  const visibleTabs = items.flatMap((item) =>
    item.kind === 'tab'
      ? [item.tab]
      : item.group.collapsed
        ? item.tabs.filter((tab) => tab.id === activeId)
        : item.tabs
  )
  const onDragEnd = (event: DragEndEvent): void => {
    const overId = event.over?.id
    if (!overId || overId === event.active.id) {
      return
    }
    const toIndex = tabs.findIndex((tab) => tab.id === overId)
    if (toIndex !== -1) {
      appStoreActions.arrangeSidebarBrowserTabs(worktreeId, {
        kind: 'move',
        tabId: String(event.active.id),
        toIndex
      })
    }
  }
  const newTabLabel = t('browser.sidebarPanel.newTab', 'New tab')
  return (
    <div
      role="tablist"
      aria-label={t('browser.sidebarPanel.tab', 'Browser')}
      className="flex h-9 min-h-9 items-center gap-1 border-b border-sidebar-border px-1.5"
    >
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext
          items={visibleTabs.map((tab) => tab.id)}
          strategy={horizontalListSortingStrategy}
        >
          <div className="scrollbar-none flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {items.map((item) =>
              item.kind === 'tab' ? (
                <DockedTab
                  key={item.tab.id}
                  worktreeId={worktreeId}
                  tab={item.tab}
                  active={item.tab.id === activeId}
                  groups={groups}
                />
              ) : (
                <React.Fragment key={item.group.id}>
                  <DockedGroupChip worktreeId={worktreeId} group={item.group} tabs={item.tabs} />
                  {item.tabs
                    .filter((tab) => !item.group.collapsed || tab.id === activeId)
                    .map((tab) => (
                      <DockedTab
                        key={tab.id}
                        worktreeId={worktreeId}
                        tab={tab}
                        active={tab.id === activeId}
                        groups={groups}
                      />
                    ))}
                </React.Fragment>
              )
            )}
          </div>
        </SortableContext>
      </DndContext>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={newTabLabel}
              onClick={onNewTab}
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent/50 hover:text-foreground"
            >
              <Plus className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {newTabLabel}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  )
}
