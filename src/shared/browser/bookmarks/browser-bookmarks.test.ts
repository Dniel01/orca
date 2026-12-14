import { describe, expect, it } from 'vitest'
import {
  bookmarkChildren,
  mergeImportedBookmarks,
  moveBookmarkNode,
  normalizeBrowserBookmarks,
  removeBookmarkNode,
  type BrowserBookmarkNode
} from './browser-bookmarks'
import { parseChromiumBookmarksFile } from './chromium-bookmarks-file'
import { BrowserBookmarksField } from '../../rpc-contract/client-ui/bot-sidebar-ui-params'

const ids = (nodes: readonly BrowserBookmarkNode[], parentId: string | null): string[] =>
  bookmarkChildren(nodes, parentId).map((node) => node.id)

const sample: BrowserBookmarkNode[] = [
  { id: 'a', kind: 'bookmark', title: 'A', url: 'https://a.test/', parentId: null },
  { id: 'f', kind: 'folder', title: 'Work', parentId: null },
  { id: 'b', kind: 'bookmark', title: 'B', url: 'https://b.test/', parentId: 'f' },
  { id: 'g', kind: 'folder', title: 'Inner', parentId: 'f' },
  { id: 'c', kind: 'bookmark', title: 'C', url: 'https://c.test/', parentId: 'g' }
]

describe('browser bookmarks', () => {
  it('survives the saved-state schema and drops broken or orphaned nodes', () => {
    const saved = JSON.parse(JSON.stringify(sample))
    expect(BrowserBookmarksField.parse(saved)).toEqual(sample)
    const dirty = [
      ...sample,
      { id: 'x', kind: 'bookmark', title: 'js', url: 'javascript:alert(1)', parentId: null },
      { id: 'y', kind: 'bookmark', title: 'lost', url: 'https://y.test/', parentId: 'gone' },
      { id: 'a', kind: 'folder', title: 'dup id', parentId: null },
      'junk'
    ]
    expect(normalizeBrowserBookmarks(dirty)).toEqual(sample)
    expect(normalizeBrowserBookmarks(undefined)).toEqual([])
  })

  it('moves among siblings and into folders, never into itself', () => {
    const reordered = moveBookmarkNode(sample, 'a', null, 1)
    expect(ids(reordered, null)).toEqual(['f', 'a'])
    const intoFolder = moveBookmarkNode(sample, 'a', 'g', 0)
    expect(ids(intoFolder, 'g')).toEqual(['a', 'c'])
    expect(ids(intoFolder, null)).toEqual(['f'])
    expect(moveBookmarkNode(sample, 'f', 'g', 0)).toEqual(sample)
  })

  it('removing a folder removes everything inside it', () => {
    expect(removeBookmarkNode(sample, 'f').map((node) => node.id)).toEqual(['a'])
  })

  it('imports a Chrome tree, skipping saved links and emptied folders', () => {
    let next = 0
    const makeId = (): string => `n${next++}`
    const chrome = parseChromiumBookmarksFile(
      JSON.stringify({
        roots: {
          bookmark_bar: {
            children: [
              { type: 'url', name: 'A again', url: 'https://a.test/' },
              { type: 'url', name: 'News', url: 'https://news.test/' },
              {
                type: 'folder',
                name: 'Only dupes',
                children: [{ type: 'url', name: 'B', url: 'https://b.test/' }]
              }
            ]
          },
          other: { children: [{ type: 'url', name: 'Docs', url: 'https://docs.test/' }] },
          synced: { children: [] }
        }
      }),
      { other: 'Other', synced: 'Mobile' }
    )
    expect(chrome).toEqual([
      { kind: 'bookmark', title: 'A again', url: 'https://a.test/' },
      { kind: 'bookmark', title: 'News', url: 'https://news.test/' },
      {
        kind: 'folder',
        title: 'Only dupes',
        children: [{ kind: 'bookmark', title: 'B', url: 'https://b.test/' }]
      },
      {
        kind: 'folder',
        title: 'Other',
        children: [{ kind: 'bookmark', title: 'Docs', url: 'https://docs.test/' }]
      }
    ])

    const merged = mergeImportedBookmarks(sample, chrome, 'From Chrome', makeId)
    expect(merged.added).toBe(2)
    expect(merged.skipped).toBe(2)
    const root = bookmarkChildren(merged.nodes, null).at(-1)!
    expect(root).toMatchObject({ kind: 'folder', title: 'From Chrome' })
    expect(bookmarkChildren(merged.nodes, root.id).map((node) => node.title)).toEqual([
      'News',
      'Other'
    ])

    // With nothing saved yet, Chrome's bar becomes this bar.
    const fresh = mergeImportedBookmarks([], chrome, 'From Chrome', makeId)
    expect(bookmarkChildren(fresh.nodes, null).map((node) => node.title)).toEqual([
      'A again',
      'News',
      'Only dupes',
      'Other'
    ])
  })

  it('reads nothing from a broken Chrome file', () => {
    expect(parseChromiumBookmarksFile('not json', { other: 'O', synced: 'M' })).toEqual([])
    expect(parseChromiumBookmarksFile('{"roots":null}', { other: 'O', synced: 'M' })).toEqual([])
  })
})
