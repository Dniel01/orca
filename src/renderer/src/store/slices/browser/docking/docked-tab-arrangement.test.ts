import { describe, expect, it } from 'vitest'
import type { BrowserWorkspace } from '../../../../../../shared/browser/workspaces/browser-workspace-types'
import { browserWorkspaceSchema } from '../../../../../../shared/workspace-session/workspace-session-browser-schema'
import { arrangeDockedBrowserTabs, dockedTabStripItems } from './docked-tab-arrangement'

const WT = 'wt-1'

function tab(id: string, extra: Partial<BrowserWorkspace> = {}): BrowserWorkspace {
  return {
    id,
    worktreeId: WT,
    url: `https://${id}.test/`,
    title: id,
    loading: false,
    faviconUrl: null,
    canGoBack: false,
    canGoForward: false,
    loadError: null,
    createdAt: 1,
    dock: 'right-sidebar',
    ...extra
  }
}

const ids = (tabs: readonly BrowserWorkspace[]): string[] => tabs.map((t) => t.id)
const groupIds = (tabs: readonly BrowserWorkspace[]): (string | null)[] =>
  tabs.map((t) => t.dockGroup?.id ?? null)

describe('sidebar browser tab order', () => {
  it('moves a tab and leaves center tabs where they were', () => {
    const tabs = [tab('a'), tab('center', { dock: undefined }), tab('b'), tab('c')]
    const next = arrangeDockedBrowserTabs(tabs, { kind: 'move', tabId: 'c', toIndex: 0 })
    expect(ids(next)).toEqual(['c', 'center', 'a', 'b'])
  })
})

describe('sidebar browser tab groups', () => {
  const grouped = (): BrowserWorkspace[] => {
    let tabs = [tab('a'), tab('b'), tab('c'), tab('d')]
    tabs = arrangeDockedBrowserTabs(tabs, {
      kind: 'add-to-group',
      tabId: 'a',
      groupId: null,
      newGroupId: 'g1'
    })
    return arrangeDockedBrowserTabs(tabs, { kind: 'add-to-group', tabId: 'c', groupId: 'g1' })
  }

  it('joins a group at its end and keeps the group together', () => {
    const tabs = grouped()
    expect(ids(tabs)).toEqual(['a', 'c', 'b', 'd'])
    expect(groupIds(tabs)).toEqual(['g1', 'g1', null, null])
    expect(dockedTabStripItems(tabs).map((item) => item.kind)).toEqual(['group', 'tab', 'tab'])
  })

  it('a tab dragged between two group tabs joins; dragged away it leaves', () => {
    let tabs = arrangeDockedBrowserTabs(grouped(), { kind: 'move', tabId: 'd', toIndex: 1 })
    expect(ids(tabs)).toEqual(['a', 'd', 'c', 'b'])
    expect(groupIds(tabs)).toEqual(['g1', 'g1', 'g1', null])
    tabs = arrangeDockedBrowserTabs(tabs, { kind: 'move', tabId: 'a', toIndex: 3 })
    expect(ids(tabs)).toEqual(['d', 'c', 'b', 'a'])
    expect(groupIds(tabs)).toEqual(['g1', 'g1', null, null])
  })

  it('renames, recolors, collapses and ungroups for every tab of the group', () => {
    let tabs = arrangeDockedBrowserTabs(grouped(), {
      kind: 'update-group',
      groupId: 'g1',
      patch: { name: 'Docs', color: '#22c55e', collapsed: true }
    })
    expect(
      new Set(tabs.filter((t) => t.dockGroup).map((t) => JSON.stringify(t.dockGroup)))
    ).toEqual(
      new Set([JSON.stringify({ id: 'g1', name: 'Docs', color: '#22c55e', collapsed: true })])
    )
    tabs = arrangeDockedBrowserTabs(tabs, { kind: 'ungroup', groupId: 'g1' })
    expect(groupIds(tabs)).toEqual([null, null, null, null])
  })

  it('a tab removed from the middle of a group lands just after it', () => {
    let tabs = arrangeDockedBrowserTabs(grouped(), {
      kind: 'add-to-group',
      tabId: 'b',
      groupId: 'g1'
    })
    tabs = arrangeDockedBrowserTabs(tabs, { kind: 'remove-from-group', tabId: 'c' })
    expect(ids(tabs)).toEqual(['a', 'b', 'c', 'd'])
    expect(groupIds(tabs)).toEqual(['g1', 'g1', null, null])
  })
})

describe('saving sidebar browser tab groups', () => {
  it('keeps order and groups across a restart, and old saves without groups still load', () => {
    const saved = {
      [WT]: [
        ...arrangeDockedBrowserTabs([tab('a'), tab('b')], {
          kind: 'add-to-group',
          tabId: 'b',
          groupId: null,
          newGroupId: 'g1'
        }),
        tab('old')
      ]
    }
    const restored = (JSON.parse(JSON.stringify(saved[WT])) as unknown[]).map((raw) =>
      browserWorkspaceSchema.parse(raw)
    )
    expect(ids(restored)).toEqual(['a', 'b', 'old'])
    expect(groupIds(restored)).toEqual([null, 'g1', null])
  })
})
