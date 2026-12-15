import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store/index'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { floatingTerminalCreateActions } from '../workspace/use-floating-terminal-create-actions'

/**
 * NeXus: the panel is a terminal and nothing else. Opening it lands in a shell, and closing the last tab
 * closes the panel, so there is never an empty panel offering a menu.
 */
export function useOpenStraightToTerminal(
  open: boolean,
  isEmpty: boolean,
  onOpenChange: (open: boolean) => void
): void {
  // Before the saved session is restored the tab list is not real yet: a tab made then would be lost.
  const sessionReady = useAppStore((state) => state.workspaceSessionReady)
  const hasTerminal = useAppStore(
    (state) => (state.tabsByWorktree[FLOATING_TERMINAL_WORKTREE_ID]?.length ?? 0) > 0
  )
  const createdForThisOpenRef = useRef(false)
  const hadTabsRef = useRef(false)
  useEffect(() => {
    if (!open) {
      createdForThisOpenRef.current = false
      hadTabsRef.current = false
      return
    }
    if (!sessionReady) {
      return
    }
    if (isEmpty && hadTabsRef.current) {
      onOpenChange(false)
      return
    }
    if (!isEmpty) {
      hadTabsRef.current = true
    }
    if (!createdForThisOpenRef.current) {
      createdForThisOpenRef.current = true
      if (!hasTerminal) {
        floatingTerminalCreateActions.createFloatingTerminalTab()
      }
    }
  }, [open, isEmpty, sessionReady, hasTerminal, onOpenChange])
}
