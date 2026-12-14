import { useEffect, useRef } from 'react'
import { floatingTerminalCreateActions } from '../workspace/use-floating-terminal-create-actions'

/** NeXus: opening an empty panel lands in a shell right away, with no menu to pick from first. */
export function useOpenStraightToTerminal(open: boolean, isEmpty: boolean): void {
  const createdForThisOpenRef = useRef(false)
  useEffect(() => {
    if (!open) {
      createdForThisOpenRef.current = false
      return
    }
    // Once per opening: closing the last tab on purpose leaves the panel empty until it is reopened.
    if (isEmpty && !createdForThisOpenRef.current) {
      createdForThisOpenRef.current = true
      floatingTerminalCreateActions.createFloatingTerminalTab()
    }
  }, [open, isEmpty])
}
