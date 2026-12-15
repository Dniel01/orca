import type { BrowserSlice, BrowserSliceSet } from '../browser-slice-contract'
import { arrangeDockedBrowserTabs } from './docked-tab-arrangement'

export function createDockedTabArrangementActions(
  set: BrowserSliceSet
): Pick<BrowserSlice, 'arrangeSidebarBrowserTabs'> {
  return {
    arrangeSidebarBrowserTabs: (worktreeId, arrangement) => {
      set((s) => {
        const tabs = s.browserTabsByWorktree[worktreeId]
        if (!tabs) {
          return {}
        }
        const next = arrangeDockedBrowserTabs(tabs, arrangement)
        const unchanged = next.every((tab, index) => tab === tabs[index])
        return unchanged
          ? {}
          : { browserTabsByWorktree: { ...s.browserTabsByWorktree, [worktreeId]: next } }
      })
    }
  }
}
