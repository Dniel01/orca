import { describe, expect, it } from 'vitest'
import { translate } from '@/i18n/i18n'
import { getDefaultRightSidebarActivityItems } from './right-sidebar-default-activity-items'
import { getVisibleRightSidebarActivityItems } from './right-sidebar-activity-visibility'
import { normalizeRightSidebarRoute } from '@/store/slices/right-sidebar/right-sidebar-route'

const shortcuts = {
  t: translate,
  explorerShortcut: '',
  sourceControlShortcut: '',
  checksShortcut: '',
  portsShortcut: ''
}

describe('Browser sidebar tab', () => {
  it('shows in git, folder and bot workspaces', () => {
    for (const state of [
      {
        isFolder: false,
        isFolderWorkspace: false,
        hasRemoteHost: false,
        isBot: false
      },
      {
        isFolder: true,
        isFolderWorkspace: true,
        hasRemoteHost: false,
        isBot: false
      },
      {
        isFolder: true,
        isFolderWorkspace: true,
        hasRemoteHost: false,
        isBot: true
      }
    ]) {
      const items = getDefaultRightSidebarActivityItems({
        ...shortcuts,
        isBot: state.isBot
      })
      const visible = getVisibleRightSidebarActivityItems(items, state)
      expect(visible.some((item) => item.id === 'browser')).toBe(true)
    }
  })

  it('survives a restart as a saved sidebar route', () => {
    expect(normalizeRightSidebarRoute('browser').rightSidebarTab).toBe('browser')
  })
})
