import type { BrowserBookmarkImportNode } from './browser-bookmarks'

// NeXus: Chrome's `Bookmarks` file (JSON): roots.bookmark_bar / other / synced, each a tree of
// { type: 'url', name, url } and { type: 'folder', name, children }.

type ChromiumBookmarkJson = {
  type?: unknown
  name?: unknown
  url?: unknown
  children?: unknown
}

const MAX_DEPTH = 64

function toImportNodes(value: unknown, depth: number): BrowserBookmarkImportNode[] {
  if (!Array.isArray(value) || depth > MAX_DEPTH) {
    return []
  }
  const out: BrowserBookmarkImportNode[] = []
  for (const raw of value as ChromiumBookmarkJson[]) {
    if (!raw || typeof raw !== 'object') {
      continue
    }
    const title = typeof raw.name === 'string' ? raw.name : ''
    if (raw.type === 'url' && typeof raw.url === 'string') {
      out.push({ kind: 'bookmark', title, url: raw.url })
    } else if (raw.type === 'folder') {
      out.push({ kind: 'folder', title, children: toImportNodes(raw.children, depth + 1) })
    }
  }
  return out
}

/** The bar's items at the top level; "Other" and "Mobile" bookmarks as folders after them. */
export function parseChromiumBookmarksFile(
  text: string,
  labels: { other: string; synced: string }
): BrowserBookmarkImportNode[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return []
  }
  const roots = (parsed as { roots?: Record<string, ChromiumBookmarkJson> } | null)?.roots
  if (!roots || typeof roots !== 'object') {
    return []
  }
  const result = toImportNodes(roots.bookmark_bar?.children, 0)
  const other = toImportNodes(roots.other?.children, 0)
  if (other.length > 0) {
    result.push({ kind: 'folder', title: labels.other, children: other })
  }
  const synced = toImportNodes(roots.synced?.children, 0)
  if (synced.length > 0) {
    result.push({ kind: 'folder', title: labels.synced, children: synced })
  }
  return result
}
