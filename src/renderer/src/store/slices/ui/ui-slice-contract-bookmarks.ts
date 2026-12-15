import type { BrowserBookmarkNode } from '../../../../../shared/browser/bookmarks/browser-bookmarks'

/** NeXus: browser bookmarks, saved with this computer's UI state. */
export type UISliceBookmarks = {
  browserBookmarks: BrowserBookmarkNode[]
  /** Replaces the bookmarks with what `change` returns and saves them. */
  updateBrowserBookmarks: (
    change: (nodes: readonly BrowserBookmarkNode[]) => BrowserBookmarkNode[]
  ) => void
}
