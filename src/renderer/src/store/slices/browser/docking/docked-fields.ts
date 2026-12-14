/** NeXus: the right sidebar Browser panel's state on the browser slice. */
export type DockedBrowserSliceFields = {
  /** The tab the Browser panel shows, per workspace; resolve it with resolveActiveDockedBrowserTabId. */
  activeDockedBrowserTabIdByWorktree: Record<string, string>
  /** Shows a sidebar browser tab and opens the sidebar on Browser. */
  selectDockedBrowserTab: (worktreeId: string, workspaceId: string) => void
}

/** NeXus: new tabs open in the right sidebar's Browser panel; 'center' keeps the old center tab
 *  (reopening a tab that was closed in the center puts it back there). */
export type DockedBrowserTabOptions = { placement?: 'center' }
