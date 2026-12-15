import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BrowserBookmarksImportCategoryResult } from '../../../shared/browser/import/browser-data-import-types'
import type { BrowserBookmarkImportNode } from '../../../shared/browser/bookmarks/browser-bookmarks'
import { parseChromiumBookmarksFile } from '../../../shared/browser/bookmarks/chromium-bookmarks-file'
import {
  CHROMIUM_BROWSERS,
  browserRootPath,
  isSafeBrowserProfileDirectory,
  type DetectedBrowser
} from '../cookies/sources/browser-cookie-source-profiles'
import { translateMain } from '../../i18n/main-i18n'

// NeXus: Chromium keeps bookmarks as plain JSON in <root>/<profile>/Bookmarks; no keychain involved.

const MAX_BOOKMARKS_FILE_BYTES = 64 * 1024 * 1024

function countBookmarks(nodes: readonly BrowserBookmarkImportNode[]): number {
  let count = 0
  for (const node of nodes) {
    count += node.kind === 'bookmark' ? 1 : countBookmarks(node.children)
  }
  return count
}

export async function importBookmarksCategory(
  browser: DetectedBrowser
): Promise<BrowserBookmarksImportCategoryResult> {
  const def = CHROMIUM_BROWSERS.find((entry) => entry.family === browser.family)
  const root = def ? (browser.rootPath ?? (await browserRootPath(def))) : null
  if (!def || !root || !isSafeBrowserProfileDirectory(browser.selectedProfile)) {
    return {
      status: 'error',
      foundCount: 0,
      error: translateMain(
        'browser.import.bookmarksUnsupported',
        'Bookmark import is not supported for {{browser}}.',
        { browser: browser.label }
      )
    }
  }
  let text: string
  try {
    text = await readFile(join(root, browser.selectedProfile, 'Bookmarks'), 'utf8')
  } catch {
    return {
      status: 'error',
      foundCount: 0,
      error: translateMain(
        'browser.import.bookmarksNotFound',
        'No bookmarks found in {{browser}}.',
        {
          browser: browser.label
        }
      )
    }
  }
  if (text.length > MAX_BOOKMARKS_FILE_BYTES) {
    return { status: 'error', foundCount: 0, error: 'Bookmarks file is too large.' }
  }
  const nodes = parseChromiumBookmarksFile(text, {
    other: translateMain('browser.import.bookmarksOther', 'Other bookmarks'),
    synced: translateMain('browser.import.bookmarksMobile', 'Mobile bookmarks')
  })
  return { status: 'success', foundCount: countBookmarks(nodes), nodes }
}
