// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import {
  drawTabsFromMain,
  type TabsDrawnFromMain
} from '@/store/slices/tabs/tabs-drawn-from-main.test-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../../shared/workspace/identity/floating-workspace-id'
import {
  dockedBrowserTabsOf,
  resolveActiveDockedBrowserTabId,
  shouldDockNewBrowserTab
} from './right-sidebar-browser-dock'

vi.mock('@/runtime/rpc/calls/runtime-rpc-call', async (importOriginal) =>
  (
    await import('@/runtime/workspace-layout/testing/layout-apply-test-transport.test-fixture')
  ).runtimeRpcClientWithLayoutApply(await importOriginal())
)
vi.mock('@/runtime/workspace-layout/frames/runtime-layout-client', async (importOriginal) =>
  (
    await import('@/runtime/workspace-layout/testing/layout-apply-test-transport.test-fixture')
  ).runtimeLayoutClientWithTestFrames(await importOriginal())
)

const WT = 'wt-1'
const OTHER_WT = 'wt-2'
let main: TabsDrawnFromMain

beforeEach(async () => {
  useAppStore.setState({
    activeWorktreeId: WT,
    activeWorkspaceExecutionHostId: 'local',
    rightSidebarOpen: false,
    rightSidebarTab: 'explorer',
    getKnownWorktreeById: (id: string) =>
      id === WT || id === OTHER_WT
        ? makeWorktree({ id, repoId: 'repo-1', path: `/repo/${id}` })
        : undefined
  })
  main = await drawTabsFromMain(useAppStore)
})

afterEach(() => {
  main.close()
  const { remoteBrowserPageHandlesByPageId } = useAppStore.getState()
  useAppStore.setState({ ...useAppStore.getInitialState(), remoteBrowserPageHandlesByPageId }, true)
})

function centerBrowserTabs(worktreeId: string): number {
  return (useAppStore.getState().unifiedTabsByWorktree[worktreeId] ?? []).filter(
    (tab) => tab.contentType === 'browser'
  ).length
}

describe('shouldDockNewBrowserTab', () => {
  it('docks ordinary tabs and leaves explicit center and floating tabs alone', () => {
    expect(shouldDockNewBrowserTab(WT, undefined)).toBe(true)
    expect(shouldDockNewBrowserTab(WT, { placement: 'center' })).toBe(false)
    expect(shouldDockNewBrowserTab(WT, { namedByPage: true })).toBe(false)
    expect(shouldDockNewBrowserTab(FLOATING_TERMINAL_WORKTREE_ID, undefined)).toBe(false)
  })
})

describe('right sidebar browser', () => {
  it('opens a new browser tab in the sidebar and shows the Browser panel', () => {
    const tab = useAppStore.getState().createBrowserTab(WT, 'https://example.test/', {
      title: 'Example'
    })
    const state = useAppStore.getState()
    expect(tab.dock).toBe('right-sidebar')
    expect(centerBrowserTabs(WT)).toBe(0)
    expect(dockedBrowserTabsOf(state.browserTabsByWorktree[WT]).map((t) => t.id)).toEqual([tab.id])
    expect(state.browserPagesByWorkspace[tab.id]).toHaveLength(1)
    expect(state.rightSidebarOpen).toBe(true)
    expect(state.rightSidebarTab).toBe('browser')
    expect(resolveActiveDockedBrowserTabId(state, WT)).toBe(tab.id)
    // The center keeps showing what it showed: the chat is never covered.
    expect(state.activeTabType).not.toBe('browser')
  })

  it('returns the same sidebar tab list until the tabs change (unstable lists crashed the panel)', () => {
    useAppStore.getState().createBrowserTab(WT, 'https://example.test/', { title: 'Example' })
    const tabs = useAppStore.getState().browserTabsByWorktree[WT]
    expect(dockedBrowserTabsOf(tabs)).toBe(dockedBrowserTabsOf(tabs))
    useAppStore.getState().createBrowserTab(WT, 'https://other.test/', { title: 'Other' })
    const next = useAppStore.getState().browserTabsByWorktree[WT]
    expect(dockedBrowserTabsOf(next)).not.toBe(dockedBrowserTabsOf(tabs))
    expect(dockedBrowserTabsOf(next)).toHaveLength(2)
  })

  it('keeps the old center tab when asked for it explicitly', async () => {
    const tab = useAppStore
      .getState()
      .createBrowserTab(WT, 'https://example.test/', { placement: 'center' })
    await main.settle()
    expect(tab.dock).toBeUndefined()
    expect(centerBrowserTabs(WT)).toBe(1)
    expect(useAppStore.getState().rightSidebarTab).toBe('explorer')
  })

  it('keeps the sidebar page and its content when main redraws the workspace', async () => {
    const side = useAppStore.getState().createBrowserTab(WT, 'https://side.test/')
    useAppStore.getState().createBrowserTab(WT, 'https://center.test/', { placement: 'center' })
    await main.settle()
    const state = useAppStore.getState()
    expect(centerBrowserTabs(WT)).toBe(1)
    expect(dockedBrowserTabsOf(state.browserTabsByWorktree[WT]).map((t) => t.id)).toEqual([side.id])
    expect(state.browserPagesByWorkspace[side.id]).toHaveLength(1)
  })

  it('stages a tab for a background workspace without opening the sidebar', () => {
    const tab = useAppStore.getState().createBrowserTab(OTHER_WT, 'https://bg.test/')
    const state = useAppStore.getState()
    expect(tab.dock).toBe('right-sidebar')
    expect(state.rightSidebarOpen).toBe(false)
    expect(resolveActiveDockedBrowserTabId(state, OTHER_WT)).toBe(tab.id)
  })

  it('keeps every page as its own sidebar tab and switches between them', () => {
    const first = useAppStore.getState().createBrowserTab(WT, 'https://one.test/')
    const second = useAppStore.getState().createBrowserTab(WT, 'https://two.test/')
    expect(resolveActiveDockedBrowserTabId(useAppStore.getState(), WT)).toBe(second.id)

    useAppStore.setState({ rightSidebarTab: 'artifacts' })
    useAppStore.getState().setActiveBrowserTab(first.id)
    const state = useAppStore.getState()
    expect(resolveActiveDockedBrowserTabId(state, WT)).toBe(first.id)
    expect(state.rightSidebarTab).toBe('browser')
    expect(state.activeTabType).not.toBe('browser')
  })

  it('falls back to the newest remaining tab when the shown one closes', () => {
    const first = useAppStore.getState().createBrowserTab(WT, 'https://one.test/')
    const second = useAppStore.getState().createBrowserTab(WT, 'https://two.test/')
    useAppStore.getState().selectDockedBrowserTab(WT, first.id)
    useAppStore.getState().closeBrowserTab(first.id)
    expect(resolveActiveDockedBrowserTabId(useAppStore.getState(), WT)).toBe(second.id)
    useAppStore.getState().closeBrowserTab(second.id)
    expect(resolveActiveDockedBrowserTabId(useAppStore.getState(), WT)).toBeNull()
  })

  it('reopens a closed sidebar tab in the sidebar', () => {
    const tab = useAppStore.getState().createBrowserTab(WT, 'https://again.test/')
    useAppStore.getState().closeBrowserTab(tab.id)
    const reopened = useAppStore.getState().reopenClosedBrowserTab(WT)
    expect(reopened?.dock).toBe('right-sidebar')
    expect(centerBrowserTabs(WT)).toBe(0)
  })

  it('surfaces an agent-focused sidebar page in the sidebar', () => {
    const tab = useAppStore.getState().createBrowserTab(WT, 'https://agent.test/')
    useAppStore.setState({ rightSidebarTab: 'vault' })
    const pageId = tab.activePageId
    expect(pageId).toBeTruthy()
    useAppStore.getState().focusBrowserTabInWorktree(WT, pageId as string)
    const state = useAppStore.getState()
    expect(state.rightSidebarTab).toBe('browser')
    expect(state.activeTabType).not.toBe('browser')
  })
})

describe('every way of opening a page lands in the sidebar', () => {
  it('a split open (CLI --split, Open Preview to the Side) adds no pane beside the chat', () => {
    const groupsBefore = useAppStore.getState().groupsByWorktree[WT]?.length ?? 0
    const sourceGroupId = useAppStore.getState().groupsByWorktree[WT]?.[0]?.id ?? 'group-1'
    const tab = useAppStore.getState().createBrowserTab(WT, 'https://split.test/', {
      split: { sourceGroupId, splitDirection: 'right' }
    })
    const state = useAppStore.getState()
    expect(tab.dock).toBe('right-sidebar')
    expect(state.groupsByWorktree[WT]?.length ?? 0).toBe(groupsBefore)
    expect(centerBrowserTabs(WT)).toBe(0)
    expect(state.rightSidebarTab).toBe('browser')
  })

  it('an agent background open still shows in the sidebar', () => {
    const tab = useAppStore
      .getState()
      .createBrowserTab(WT, 'https://agent-bg.test/', { activate: false })
    const state = useAppStore.getState()
    expect(state.rightSidebarTab).toBe('browser')
    expect(resolveActiveDockedBrowserTabId(state, WT)).toBe(tab.id)
  })

  it('restoring a saved session gives no center tab to a sidebar page', () => {
    useAppStore.setState({
      worktreesByRepo: {
        'repo-1': [makeWorktree({ id: WT, repoId: 'repo-1', path: `/repo/${WT}` })]
      }
    })
    useAppStore.getState().hydrateBrowserSession({
      activeRepoId: null,
      activeWorktreeId: WT,
      activeTabId: null,
      tabsByWorktree: {},
      terminalLayoutsByTabId: {},
      dockedBrowserTabsByWorktree: {
        [WT]: [
          {
            id: 'saved-page',
            worktreeId: WT,
            url: 'https://example.test/',
            title: 'Saved',
            loading: false,
            faviconUrl: null,
            canGoBack: false,
            canGoForward: false,
            loadError: null,
            createdAt: 1
          }
        ]
      }
    })
    const state = useAppStore.getState()
    expect(dockedBrowserTabsOf(state.browserTabsByWorktree[WT]).map((t) => t.id)).toEqual([
      'saved-page'
    ])
    expect(centerBrowserTabs(WT)).toBe(0)
  })
})
