import { useEffect, useLayoutEffect, useState } from 'react'
import type { FloatingTerminalPanelBounds } from '../geometry/floating-terminal-panel-bounds'
import {
  clampDockBottomHeight,
  resolveDockedPanelBounds,
  type Viewport
} from './terminal-dock-bounds'
import { useTerminalDockSlot, type TerminalDockSlot } from './terminal-dock-slot'
import { useTerminalDockState, type TerminalDock } from './terminal-dock-state'

function readViewport(): Viewport {
  return { width: window.innerWidth, height: window.innerHeight }
}

function useViewport(): Viewport {
  const [viewport, setViewport] = useState(readViewport)
  useEffect(() => {
    const update = (): void => setViewport(readViewport())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return viewport
}

export const DOCK_BOTTOM_VAR = '--nexus-terminal-dock-bottom'
export const DOCK_RIGHT_VAR = '--nexus-terminal-dock-right'

export type TerminalDockView = {
  dock: TerminalDock
  /** Null while floating: the panel keeps Orca's own bounds. */
  dockedBounds: FloatingTerminalPanelBounds | null
  viewport: Viewport
}

/** The bottom panel fills the gap the page leaves for it: right of the projects list, above the terminal bar. */
function boundsInSlot(slot: TerminalDockSlot, height: number): FloatingTerminalPanelBounds {
  const barTop = slot.top + slot.height
  return { left: slot.left, top: barTop - height, width: slot.width, height }
}

/** Docked rect for the panel, and room made for it in the app layout so the panel covers nothing. */
export function useTerminalDock(open: boolean): TerminalDockView {
  const state = useTerminalDockState()
  const viewport = useViewport()
  const slot = useTerminalDockSlot()
  // NeXus: with the page's own gap in place, the bottom panel starts where the page starts, not at the window edge.
  const dockedBounds =
    state.dock === 'bottom' && slot
      ? boundsInSlot(slot, clampDockBottomHeight(state.bottomHeight, viewport))
      : resolveDockedPanelBounds(state, viewport)

  // The page's gap already makes room below; only the old full-width layout needs the padding.
  const reserveBottom =
    open && state.dock === 'bottom' && !slot && dockedBounds ? dockedBounds.height : 0
  const reserveRight = open && state.dock === 'right' && dockedBounds ? dockedBounds.width : 0
  useLayoutEffect(() => {
    const root = document.documentElement.style
    root.setProperty(DOCK_BOTTOM_VAR, `${reserveBottom}px`)
    root.setProperty(DOCK_RIGHT_VAR, `${reserveRight}px`)
  }, [reserveBottom, reserveRight])
  useEffect(
    () => () => {
      const root = document.documentElement.style
      root.setProperty(DOCK_BOTTOM_VAR, '0px')
      root.setProperty(DOCK_RIGHT_VAR, '0px')
    },
    []
  )

  return { dock: state.dock, dockedBounds, viewport }
}
