import type { BrowserWorkspace } from '../browser/workspaces/browser-workspace-types'
import type { WorkspaceSessionState } from './workspace-session-state-types'

// NeXus: the right sidebar's browser tabs belong to the window, not to the tab layout main owns. They are saved in
// their own field, so main never gives them a center tab and a frame never drops them.

type TabsByWorktree = Record<string, BrowserWorkspace[]>

export function isRightSidebarBrowserTab(tab: Pick<BrowserWorkspace, 'dock'>): boolean {
  return tab.dock === 'right-sidebar'
}

function filterTabs(
  tabsByWorktree: TabsByWorktree,
  keep: (tab: BrowserWorkspace) => boolean,
  keepsEmpty: boolean
): TabsByWorktree {
  return Object.fromEntries(
    Object.entries(tabsByWorktree).flatMap(([worktreeId, tabs]) => {
      const kept = tabs.filter(keep)
      return kept.length > 0 || keepsEmpty ? [[worktreeId, kept] as const] : []
    })
  )
}

/** The sidebar's tabs alone; a workspace without any has no entry. */
export function dockedBrowserTabsByWorktreeOf(tabsByWorktree: TabsByWorktree): TabsByWorktree {
  return filterTabs(tabsByWorktree, isRightSidebarBrowserTab, false)
}

/** The tabs main's layout holds; every workspace keeps its entry. */
export function layoutBrowserTabsByWorktreeOf(tabsByWorktree: TabsByWorktree): TabsByWorktree {
  return filterTabs(tabsByWorktree, (tab) => !isRightSidebarBrowserTab(tab), true)
}

/** Every saved browser tab of both homes; a tab in both is the sidebar's. */
export function savedBrowserTabsByWorktreeOf(
  session: Pick<WorkspaceSessionState, 'browserTabsByWorktree' | 'dockedBrowserTabsByWorktree'>
): TabsByWorktree {
  const layout = session.browserTabsByWorktree ?? {}
  const docked = session.dockedBrowserTabsByWorktree
  if (!docked || Object.keys(docked).length === 0) {
    return layout
  }
  const merged: TabsByWorktree = { ...layout }
  for (const [worktreeId, tabs] of Object.entries(docked)) {
    const dockedIds = new Set(tabs.map((tab) => tab.id))
    merged[worktreeId] = [
      ...(layout[worktreeId] ?? []).filter((tab) => !dockedIds.has(tab.id)),
      ...tabs.map((tab) => (tab.dock ? tab : { ...tab, dock: 'right-sidebar' as const }))
    ]
  }
  return merged
}

/** Earlier builds saved sidebar tabs among the layout's; this moves them once. Same object when there are none. */
export function withDockedBrowserTabsApart(session: WorkspaceSessionState): WorkspaceSessionState {
  const tabsByWorktree = session.browserTabsByWorktree
  if (
    !tabsByWorktree ||
    !Object.values(tabsByWorktree).some((tabs) => tabs.some(isRightSidebarBrowserTab))
  ) {
    return session
  }
  return {
    ...session,
    browserTabsByWorktree: layoutBrowserTabsByWorktreeOf(tabsByWorktree),
    dockedBrowserTabsByWorktree: dockedBrowserTabsByWorktreeOf(
      savedBrowserTabsByWorktreeOf(session)
    )
  }
}
