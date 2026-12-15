import type { UISlice, UISliceGet, UISliceSet } from './ui-slice-contract'
import { normalizeBrowserBookmarks } from '../../../../../shared/browser/bookmarks/browser-bookmarks'

export function createUiBrowserBookmarkActions(
  set: UISliceSet,
  get: UISliceGet
): Pick<UISlice, 'browserBookmarks' | 'updateBrowserBookmarks'> {
  return {
    browserBookmarks: [],
    updateBrowserBookmarks: (change) => {
      const current = get().browserBookmarks
      const next = change(current)
      if (next === current) {
        return
      }
      const browserBookmarks = normalizeBrowserBookmarks(next)
      set({ browserBookmarks })
      window.api.ui.set({ browserBookmarks }).catch(console.error)
    }
  }
}
