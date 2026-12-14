import type {
  BrowserPage,
  BrowserWorkspace
} from '../../../../../../shared/browser/workspaces/browser-workspace-types'
import { ORCA_BROWSER_BLANK_URL } from '../../../../../../shared/browser/browser-blank-page'
import type { BrowserSliceSet, CreateBrowserTabOptions } from '../browser-slice-contract'
import { revealDockedBrowserTabPatch } from './right-sidebar-browser-dock'

/** NeXus: records a new right-sidebar tab. No center unified tab and no center surface change:
 *  the tab shows in the sidebar's Browser panel, which opens for its workspace. */
export function drawDockedBrowserTab(
  set: BrowserSliceSet,
  {
    worktreeId,
    browserTab,
    page,
    options
  }: {
    worktreeId: string
    browserTab: BrowserWorkspace
    page: BrowserPage
    options: CreateBrowserTabOptions | undefined
  }
): void {
  const workspaceId = browserTab.id
  const shouldActivate = options?.activate ?? true
  const shouldFocusAddressBar =
    shouldActivate &&
    !page.docLocation &&
    (options?.focusAddressBar ??
      (page.url === 'about:blank' || page.url === ORCA_BROWSER_BLANK_URL))
  set((s) => ({
    browserTabsByWorktree: {
      ...s.browserTabsByWorktree,
      [worktreeId]: [...(s.browserTabsByWorktree[worktreeId] ?? []), browserTab]
    },
    browserPagesByWorkspace: { ...s.browserPagesByWorkspace, [workspaceId]: [page] },
    ...(shouldFocusAddressBar
      ? {
          pendingAddressBarFocusByPageId: {
            ...s.pendingAddressBarFocusByPageId,
            [page.id]: true as const
          },
          pendingAddressBarFocusByTabId: {
            ...s.pendingAddressBarFocusByTabId,
            [workspaceId]: true as const,
            [page.id]: true as const
          }
        }
      : {}),
    // Every new page shows in the sidebar, agents' background opens too: one predictable place.
    ...revealDockedBrowserTabPatch(s, worktreeId, workspaceId, { reveal: true })
  }))
  // Activating by creation must reach main like a tab switch does, so agents drive this page.
  if (
    shouldActivate &&
    !page.browserRuntimeEnvironmentId &&
    typeof window !== 'undefined' &&
    window.api?.browser
  ) {
    window.api.browser.notifyActiveTabChanged({ browserPageId: page.id }).catch(() => {})
  }
}
