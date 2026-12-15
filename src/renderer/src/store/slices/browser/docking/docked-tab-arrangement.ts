import type {
  BrowserWorkspace,
  DockedBrowserTabGroup
} from '../../../../../../shared/browser/workspaces/browser-workspace-types'
import { isDockedBrowserTab } from './right-sidebar-browser-dock'

// NeXus: order and Chrome-style groups for the right sidebar's browser tabs. The order is the order of
// the docked tabs inside browserTabsByWorktree; a group is a run of adjacent tabs sharing `dockGroup`.

/** New groups take the next of these, like Chrome; the tab color picker can change it. */
export const DOCKED_TAB_GROUP_COLORS = [
  '#3b82f6',
  '#a855f7',
  '#ec4899',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#14b8a6',
  '#9ca3af'
] as const

export type DockedTabArrangement =
  /** `toIndex` is the tab's final position among the sidebar tabs. */
  | { kind: 'move'; tabId: string; toIndex: number }
  /** `groupId: null` starts a new group with `newGroupId`. */
  | { kind: 'add-to-group'; tabId: string; groupId: string | null; newGroupId?: string }
  | { kind: 'remove-from-group'; tabId: string }
  | {
      kind: 'update-group'
      groupId: string
      patch: Partial<Pick<DockedBrowserTabGroup, 'name' | 'color' | 'collapsed'>>
    }
  | { kind: 'ungroup'; groupId: string }

export type DockedTabStripItem =
  | { kind: 'tab'; tab: BrowserWorkspace }
  | { kind: 'group'; group: DockedBrowserTabGroup; tabs: BrowserWorkspace[] }

function withoutGroup(tab: BrowserWorkspace): BrowserWorkspace {
  if (!tab.dockGroup) {
    return tab
  }
  const { dockGroup: _dropped, ...rest } = tab
  return rest
}

/** Keeps each group's tabs adjacent, at the place of its first tab. */
export function normalizeDockedTabGroups(docked: readonly BrowserWorkspace[]): BrowserWorkspace[] {
  const emitted = new Set<string>()
  const out: BrowserWorkspace[] = []
  for (const tab of docked) {
    const groupId = tab.dockGroup?.id
    if (!groupId) {
      out.push(tab)
      continue
    }
    if (emitted.has(groupId)) {
      continue
    }
    emitted.add(groupId)
    out.push(...docked.filter((member) => member.dockGroup?.id === groupId))
  }
  return out
}

function groupOf(
  docked: readonly BrowserWorkspace[],
  groupId: string
): DockedBrowserTabGroup | null {
  return docked.find((tab) => tab.dockGroup?.id === groupId)?.dockGroup ?? null
}

function nextGroupColor(docked: readonly BrowserWorkspace[]): string {
  const groupCount = new Set(docked.flatMap((tab) => (tab.dockGroup ? [tab.dockGroup.id] : [])))
    .size
  return DOCKED_TAB_GROUP_COLORS[groupCount % DOCKED_TAB_GROUP_COLORS.length]
}

function move(docked: BrowserWorkspace[], tabId: string, toIndex: number): BrowserWorkspace[] {
  const from = docked.findIndex((tab) => tab.id === tabId)
  if (from === -1) {
    return docked
  }
  const list = docked.slice()
  const [moving] = list.splice(from, 1)
  const at = Math.max(0, Math.min(toIndex, list.length))
  const prevGroup = list[at - 1]?.dockGroup
  const nextGroup = list[at]?.dockGroup
  // Dropped between two tabs of one group → joins it; next to its own group → stays; else leaves.
  let placed: BrowserWorkspace
  if (prevGroup && nextGroup && prevGroup.id === nextGroup.id) {
    placed = { ...moving, dockGroup: prevGroup }
  } else if (
    moving.dockGroup &&
    (prevGroup?.id === moving.dockGroup.id || nextGroup?.id === moving.dockGroup.id)
  ) {
    placed = moving
  } else {
    placed = withoutGroup(moving)
  }
  list.splice(at, 0, placed)
  return list
}

function arrangeDocked(docked: BrowserWorkspace[], op: DockedTabArrangement): BrowserWorkspace[] {
  switch (op.kind) {
    case 'move':
      return move(docked, op.tabId, op.toIndex)
    case 'add-to-group': {
      const tab = docked.find((candidate) => candidate.id === op.tabId)
      if (!tab) {
        return docked
      }
      if (op.groupId === null) {
        if (!op.newGroupId) {
          return docked
        }
        const group = { id: op.newGroupId, name: '', color: nextGroupColor(docked) }
        return docked.map((candidate) =>
          candidate.id === tab.id ? { ...candidate, dockGroup: group } : candidate
        )
      }
      const group = groupOf(docked, op.groupId)
      if (!group) {
        return docked
      }
      // Joins at the end of the group, like Chrome.
      const rest = docked.filter((candidate) => candidate.id !== tab.id)
      const lastMember = rest.findLastIndex((candidate) => candidate.dockGroup?.id === group.id)
      rest.splice(lastMember + 1, 0, { ...tab, dockGroup: group })
      return rest
    }
    case 'remove-from-group': {
      const tab = docked.find((candidate) => candidate.id === op.tabId)
      if (!tab?.dockGroup) {
        return docked
      }
      // Leaves to just after its old group.
      const rest = docked.filter((candidate) => candidate.id !== tab.id)
      const lastMember = rest.findLastIndex(
        (candidate) => candidate.dockGroup?.id === tab.dockGroup?.id
      )
      const at = lastMember !== -1 ? lastMember + 1 : docked.indexOf(tab)
      rest.splice(at, 0, withoutGroup(tab))
      return rest
    }
    case 'update-group': {
      const group = groupOf(docked, op.groupId)
      if (!group) {
        return docked
      }
      const updated = { ...group, ...op.patch }
      return docked.map((tab) =>
        tab.dockGroup?.id === op.groupId ? { ...tab, dockGroup: updated } : tab
      )
    }
    case 'ungroup':
      return docked.map((tab) => (tab.dockGroup?.id === op.groupId ? withoutGroup(tab) : tab))
  }
}

/** Applies one change to a workspace's browser tabs; center tabs keep their places. */
export function arrangeDockedBrowserTabs(
  tabs: readonly BrowserWorkspace[],
  op: DockedTabArrangement
): BrowserWorkspace[] {
  const docked = tabs.filter(isDockedBrowserTab)
  const arranged = normalizeDockedTabGroups(arrangeDocked(docked, op))
  let next = 0
  return tabs.map((tab) => (isDockedBrowserTab(tab) ? arranged[next++] : tab))
}

/** The tab row's items: loose tabs, and each group with its tabs. */
export function dockedTabStripItems(docked: readonly BrowserWorkspace[]): DockedTabStripItem[] {
  const items: DockedTabStripItem[] = []
  for (const tab of normalizeDockedTabGroups(docked)) {
    const last = items.at(-1)
    if (tab.dockGroup && last?.kind === 'group' && last.group.id === tab.dockGroup.id) {
      last.tabs.push(tab)
    } else if (tab.dockGroup) {
      items.push({ kind: 'group', group: tab.dockGroup, tabs: [tab] })
    } else {
      items.push({ kind: 'tab', tab })
    }
  }
  return items
}
