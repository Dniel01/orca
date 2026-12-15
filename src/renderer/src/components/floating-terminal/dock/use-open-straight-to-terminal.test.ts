// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  state: { workspaceSessionReady: true, tabsByWorktree: {} as Record<string, unknown[]> }
}))
vi.mock('@/store/index', () => ({
  useAppStore: (select: (state: typeof mocks.state) => unknown) => select(mocks.state)
}))
vi.mock('../workspace/use-floating-terminal-create-actions', () => ({
  floatingTerminalCreateActions: { createFloatingTerminalTab: mocks.create }
}))

import { useOpenStraightToTerminal } from './use-open-straight-to-terminal'

describe('useOpenStraightToTerminal', () => {
  const onOpenChange = vi.fn()
  const render = (initialProps: { open: boolean; isEmpty: boolean }) =>
    renderHook(({ open, isEmpty }) => useOpenStraightToTerminal(open, isEmpty, onOpenChange), {
      initialProps
    })

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.state.workspaceSessionReady = true
    mocks.state.tabsByWorktree = {}
  })

  it('opens one terminal when the panel opens empty', () => {
    const { rerender } = render({ open: true, isEmpty: true })
    rerender({ open: true, isEmpty: true })
    expect(mocks.create).toHaveBeenCalledTimes(1)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('waits for the saved session before opening a terminal', () => {
    mocks.state.workspaceSessionReady = false
    const { rerender } = render({ open: true, isEmpty: true })
    expect(mocks.create).not.toHaveBeenCalled()
    mocks.state.workspaceSessionReady = true
    rerender({ open: true, isEmpty: true })
    expect(mocks.create).toHaveBeenCalledTimes(1)
  })

  it('closes the panel when its last tab is closed', () => {
    const { rerender } = render({ open: true, isEmpty: false })
    rerender({ open: true, isEmpty: true })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
