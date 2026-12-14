import type { BrowserWorkspace } from '../../../../../../shared/browser/workspaces/browser-workspace-types'
import { isFloatingWorkspaceId } from '../../../../../../shared/workspace/identity/floating-workspace-worktree'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../../../shared/workspace-layout/layout-owner-switch'
import type { AppState } from '../../../types'
import type { CreateBrowserTabOptions } from '../browser-slice-contract'

// NeXus: browser tabs live in the right sidebar's Browser panel, so the chat in the center is never covered.
// A docked tab is a normal BrowserWorkspace with `dock: 'right-sidebar'` and no center unified tab.

const EMPTY_DOCKED_TABS: readonly BrowserWorkspace[] = []
const dockedTabsCache = new WeakMap<readonly BrowserWorkspace[], readonly BrowserWorkspace[]>()

export function isDockedBrowserTab(
  tab: Pick<BrowserWorkspace, 'dock'> | null | undefined
): boolean {
  return tab?.dock === 'right-sidebar'
}

/** Which new browser tabs open in the sidebar: every one in a normal workspace. The floating
 *  workspace has no right sidebar, and a layout-owner build draws tabs from main's frame. */
export function shouldDockNewBrowserTab(
  worktreeId: string,
  options: Pick<CreateBrowserTabOptions, 'namedByPage' | 'placement'> | undefined,
  layoutOwnerIsMain: boolean = ORCA_LAYOUT_OWNER_IS_MAIN
): boolean {
  return (
    !layoutOwnerIsMain &&
    !options?.namedByPage &&
    options?.placement !== 'center' &&
    !isFloatingWorkspaceId(worktreeId)
  )
}

export function dockedBrowserTabsOf(
  tabs: readonly BrowserWorkspace[] | undefined
): readonly BrowserWorkspace[] {
  if (!tabs || tabs.length === 0) {
    return EMPTY_DOCKED_TABS
  }
  // Same input array → same result, so store selectors stay stable (a fresh array re-renders forever).
  const cached = dockedTabsCache.get(tabs)
  if (cached) {
    return cached
  }
  const filtered = tabs.filter(isDockedBrowserTab)
  const docked = filtered.length === 0 ? EMPTY_DOCKED_TABS : filtered
  dockedTabsCache.set(tabs, docked)
  return docked
}

/** The sidebar's shown tab: the remembered one while it is still open, else the newest. */
export function resolveActiveDockedBrowserTabId(
  state: Pick<AppState, 'browserTabsByWorktree' | 'activeDockedBrowserTabIdByWorktree'>,
  worktreeId: string
): string | null {
  const docked = dockedBrowserTabsOf(state.browserTabsByWorktree[worktreeId])
  const remembered = state.activeDockedBrowserTabIdByWorktree[worktreeId]
  if (remembered && docked.some((tab) => tab.id === remembered)) {
    return remembered
  }
  return docked.at(-1)?.id ?? null
}

/** Selects a docked tab and, when its workspace is on screen, opens the sidebar on Browser. */
export function revealDockedBrowserTabPatch(
  s: Pick<
    AppState,
    'activeWorktreeId' | 'activeDockedBrowserTabIdByWorktree' | 'rightSidebarRouteRequestId'
  >,
  worktreeId: string,
  workspaceId: string,
  options: { reveal: boolean }
): Partial<AppState> {
  const selection = {
    activeDockedBrowserTabIdByWorktree: {
      ...s.activeDockedBrowserTabIdByWorktree,
      [worktreeId]: workspaceId
    }
  }
  if (!options.reveal || s.activeWorktreeId !== worktreeId) {
    return selection
  }
  return {
    ...selection,
    rightSidebarOpen: true,
    rightSidebarTab: 'browser',
    rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1,
    rightSidebarRouteFocusesVaultSearch: false
  }
}
