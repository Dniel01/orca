// NeXus: browser bookmarks with folders. A flat list where each node names its parent; the order of
// siblings is their order in the list. `parentId: null` is the bookmarks bar.

export type BrowserBookmarkNode =
  | { id: string; kind: 'folder'; title: string; parentId: string | null }
  | { id: string; kind: 'bookmark'; title: string; url: string; parentId: string | null }

/** An imported tree, before it gets ids. */
export type BrowserBookmarkImportNode =
  | { kind: 'folder'; title: string; children: BrowserBookmarkImportNode[] }
  | { kind: 'bookmark'; title: string; url: string }

export const BROWSER_BOOKMARKS_MAX = 20_000

const BOOKMARKABLE_URL = /^(https?|file):/i

export function isBookmarkableUrl(url: string): boolean {
  return BOOKMARKABLE_URL.test(url)
}

export function bookmarkChildren(
  nodes: readonly BrowserBookmarkNode[],
  parentId: string | null
): BrowserBookmarkNode[] {
  return nodes.filter((node) => node.parentId === parentId)
}

export function findBookmarkByUrl(
  nodes: readonly BrowserBookmarkNode[],
  url: string
): Extract<BrowserBookmarkNode, { kind: 'bookmark' }> | null {
  for (const node of nodes) {
    if (node.kind === 'bookmark' && node.url === url) {
      return node
    }
  }
  return null
}

function descendantIds(nodes: readonly BrowserBookmarkNode[], id: string): Set<string> {
  const ids = new Set([id])
  let grew = true
  while (grew) {
    grew = false
    for (const node of nodes) {
      if (node.parentId && ids.has(node.parentId) && !ids.has(node.id)) {
        ids.add(node.id)
        grew = true
      }
    }
  }
  return ids
}

export function addBookmarkNode(
  nodes: readonly BrowserBookmarkNode[],
  node: BrowserBookmarkNode
): BrowserBookmarkNode[] {
  if (nodes.some((existing) => existing.id === node.id)) {
    return [...nodes]
  }
  return normalizeBrowserBookmarks([...nodes, node])
}

/** Removing a folder removes everything inside it. */
export function removeBookmarkNode(
  nodes: readonly BrowserBookmarkNode[],
  id: string
): BrowserBookmarkNode[] {
  const gone = descendantIds(nodes, id)
  return nodes.filter((node) => !gone.has(node.id))
}

export function renameBookmarkNode(
  nodes: readonly BrowserBookmarkNode[],
  id: string,
  title: string
): BrowserBookmarkNode[] {
  return nodes.map((node) => (node.id === id ? { ...node, title } : node))
}

/** Moves a node into `parentId` at `index` among its new siblings; a folder never moves into itself. */
export function moveBookmarkNode(
  nodes: readonly BrowserBookmarkNode[],
  id: string,
  parentId: string | null,
  index: number
): BrowserBookmarkNode[] {
  const node = nodes.find((candidate) => candidate.id === id)
  if (!node || (parentId !== null && descendantIds(nodes, id).has(parentId))) {
    return [...nodes]
  }
  const rest = nodes.filter((candidate) => candidate.id !== id)
  const siblings = rest.filter((candidate) => candidate.parentId === parentId)
  const clamped = Math.max(0, Math.min(index, siblings.length))
  const anchor = siblings[clamped]
  const at = anchor ? rest.indexOf(anchor) : rest.length
  rest.splice(at, 0, { ...node, parentId })
  return rest
}

/** Drops broken nodes (unknown kind, missing parent, bad url) from saved or imported data. */
export function normalizeBrowserBookmarks(value: unknown): BrowserBookmarkNode[] {
  if (!Array.isArray(value)) {
    return []
  }
  const seen = new Set<string>()
  const valid: BrowserBookmarkNode[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') {
      continue
    }
    const node = raw as Record<string, unknown>
    const id = node.id
    const title = typeof node.title === 'string' ? node.title : ''
    const parentId = typeof node.parentId === 'string' ? node.parentId : null
    if (typeof id !== 'string' || !id || seen.has(id)) {
      continue
    }
    if (node.kind === 'folder') {
      valid.push({ id, kind: 'folder', title, parentId })
    } else if (
      node.kind === 'bookmark' &&
      typeof node.url === 'string' &&
      isBookmarkableUrl(node.url)
    ) {
      valid.push({ id, kind: 'bookmark', title, url: node.url, parentId })
    } else {
      continue
    }
    seen.add(id)
  }
  const folderIds = new Set(valid.filter((node) => node.kind === 'folder').map((node) => node.id))
  const kept = valid.filter((node) => node.parentId === null || folderIds.has(node.parentId))
  // An orphaned folder's children go too.
  const keptIds = new Set(kept.map((node) => node.id))
  return kept
    .filter((node) => node.parentId === null || keptIds.has(node.parentId))
    .slice(0, BROWSER_BOOKMARKS_MAX)
}

/**
 * Adds an imported tree, skipping links already saved and folders left empty. With no bookmarks yet
 * it lands straight on the bar; otherwise inside one folder named `folderTitle`.
 */
export function mergeImportedBookmarks(
  nodes: readonly BrowserBookmarkNode[],
  imported: readonly BrowserBookmarkImportNode[],
  folderTitle: string,
  makeId: () => string
): { nodes: BrowserBookmarkNode[]; added: number; skipped: number } {
  const knownUrls = new Set(nodes.flatMap((node) => (node.kind === 'bookmark' ? [node.url] : [])))
  const added: BrowserBookmarkNode[] = []
  let addedCount = 0
  let skipped = 0
  const place = (items: readonly BrowserBookmarkImportNode[], parentId: string | null): boolean => {
    let placedAny = false
    for (const item of items) {
      if (item.kind === 'bookmark') {
        if (!isBookmarkableUrl(item.url) || knownUrls.has(item.url)) {
          skipped++
          continue
        }
        knownUrls.add(item.url)
        added.push({
          id: makeId(),
          kind: 'bookmark',
          title: item.title,
          url: item.url,
          parentId
        })
        addedCount++
        placedAny = true
        continue
      }
      const folder: BrowserBookmarkNode = {
        id: makeId(),
        kind: 'folder',
        title: item.title,
        parentId
      }
      const mark = added.length
      added.push(folder)
      if (!place(item.children, folder.id)) {
        added.splice(mark, 1)
      } else {
        placedAny = true
      }
    }
    return placedAny
  }
  if (nodes.length === 0) {
    place(imported, null)
    return { nodes: normalizeBrowserBookmarks(added), added: addedCount, skipped }
  }
  const root: BrowserBookmarkNode = {
    id: makeId(),
    kind: 'folder',
    title: folderTitle,
    parentId: null
  }
  if (!place(imported, root.id)) {
    return { nodes: [...nodes], added: 0, skipped }
  }
  return {
    nodes: normalizeBrowserBookmarks([...nodes, root, ...added]),
    added: addedCount,
    skipped
  }
}
