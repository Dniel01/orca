import { describe, expect, it } from 'vitest'
import type { BrowserWorkspace } from '../browser/workspaces/browser-workspace-types'
import { getDefaultWorkspaceSession } from '../orca-profiles/constants'
import { loadWorkspaceLayoutWithoutReport } from '../workspace-layout/persistence/workspace-layout-load'
import { nameBasedLoadContext } from '../workspace-layout/persistence/workspace-layout-minted-ids'
import { saveWorkspaceLayout } from '../workspace-layout/persistence/workspace-layout-save'
import { savedBrowserTabsByWorktreeOf, withDockedBrowserTabsApart } from './docked-browser-tabs'

const tab = (id: string, dock?: 'right-sidebar'): BrowserWorkspace =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only id and dock are read here.
  ({ id, worktreeId: 'wt', ...(dock ? { dock } : {}) }) as BrowserWorkspace

describe('docked browser tabs in a saved session', () => {
  it('moves sidebar tabs an earlier build saved among the layout ones, once', () => {
    const old = {
      ...getDefaultWorkspaceSession(),
      browserTabsByWorktree: { wt: [tab('center'), tab('side', 'right-sidebar')] }
    }
    const moved = withDockedBrowserTabsApart(old)
    expect(moved.browserTabsByWorktree).toEqual({ wt: [tab('center')] })
    expect(moved.dockedBrowserTabsByWorktree).toEqual({ wt: [tab('side', 'right-sidebar')] })
    expect(withDockedBrowserTabsApart(moved)).toBe(moved)
  })

  it('keeps tabs already apart when it moves another', () => {
    const moved = withDockedBrowserTabsApart({
      ...getDefaultWorkspaceSession(),
      browserTabsByWorktree: { wt: [tab('late', 'right-sidebar')] },
      dockedBrowserTabsByWorktree: { wt: [tab('side', 'right-sidebar')] }
    })
    expect(moved.dockedBrowserTabsByWorktree?.wt?.map((entry) => entry.id).sort()).toEqual([
      'late',
      'side'
    ])
  })

  it('reads both homes, and a tab in both once as the sidebar’s', () => {
    expect(
      savedBrowserTabsByWorktreeOf({
        browserTabsByWorktree: { wt: [tab('center'), tab('side')] },
        dockedBrowserTabsByWorktree: { wt: [tab('side', 'right-sidebar')] }
      })
    ).toEqual({ wt: [tab('center'), tab('side', 'right-sidebar')] })
  })

  it('gets no center tab from main’s loader, which hands it back as it was saved', () => {
    const side = {
      ...tab('side', 'right-sidebar'),
      url: 'https://example.com/',
      title: 'Example',
      loading: false,
      faviconUrl: null,
      canGoBack: false,
      canGoForward: false,
      loadError: null,
      createdAt: 1
    }
    const session = withDockedBrowserTabsApart({
      ...getDefaultWorkspaceSession(),
      browserTabsByWorktree: { 'repo::/wt': [{ ...side, worktreeId: 'repo::/wt' }] }
    })
    const saved = saveWorkspaceLayout(
      loadWorkspaceLayoutWithoutReport('local', session, nameBasedLoadContext())
    )
    expect(Object.values(saved.unifiedTabs ?? {}).flat()).toEqual([])
    expect(saved.dockedBrowserTabsByWorktree).toEqual(session.dockedBrowserTabsByWorktree)
  })
})
