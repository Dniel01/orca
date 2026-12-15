import { useAppStore } from '@/store/index'
import {
  bookmarkChildren,
  type BrowserBookmarkNode
} from '../../../../../shared/browser/bookmarks/browser-bookmarks'

export type BookmarkFolderOption = { id: string; title: string; depth: number }

/** Every folder, depth-first in bar order, for "save in" pickers. */
export function bookmarkFolderOptions(
  nodes: readonly BrowserBookmarkNode[],
  excludeId?: string
): BookmarkFolderOption[] {
  const out: BookmarkFolderOption[] = []
  const walk = (parentId: string | null, depth: number): void => {
    for (const node of bookmarkChildren(nodes, parentId)) {
      if (node.kind === 'folder' && node.id !== excludeId) {
        out.push({ id: node.id, title: node.title, depth })
        walk(node.id, depth + 1)
      }
    }
  }
  walk(null, 0)
  return out
}

export function openBookmarkInNewTab(worktreeId: string, url: string, title: string): void {
  // The app's single browser lives in the right sidebar, so a new tab lands there.
  useAppStore.getState().createBrowserTab(worktreeId, url, {
    title: title || url,
    browserRuntimeEnvironmentId: null
  })
}
