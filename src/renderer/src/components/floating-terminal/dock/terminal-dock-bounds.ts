import type { FloatingTerminalPanelBounds } from '../geometry/floating-terminal-panel-bounds'
import { TITLEBAR_SAFE_TOP } from '../geometry/floating-terminal-panel-bounds'
import {
  MIN_DOCK_BOTTOM_HEIGHT,
  MIN_DOCK_REMAINING,
  MIN_DOCK_RIGHT_WIDTH,
  type TerminalDockState
} from './terminal-dock-state'

export type Viewport = { width: number; height: number }

export function clampDockBottomHeight(height: number, viewport: Viewport): number {
  const max = Math.max(
    MIN_DOCK_BOTTOM_HEIGHT,
    viewport.height - TITLEBAR_SAFE_TOP - MIN_DOCK_REMAINING
  )
  return Math.round(Math.min(Math.max(height, MIN_DOCK_BOTTOM_HEIGHT), max))
}

export function clampDockRightWidth(width: number, viewport: Viewport): number {
  const max = Math.max(MIN_DOCK_RIGHT_WIDTH, viewport.width - MIN_DOCK_REMAINING)
  return Math.round(Math.min(Math.max(width, MIN_DOCK_RIGHT_WIDTH), max))
}

/** The panel's rect when it is docked; null for the floating window, which keeps Orca's own bounds. */
export function resolveDockedPanelBounds(
  state: TerminalDockState,
  viewport: Viewport
): FloatingTerminalPanelBounds | null {
  if (state.dock === 'bottom') {
    const height = clampDockBottomHeight(state.bottomHeight, viewport)
    return { left: 0, top: viewport.height - height, width: viewport.width, height }
  }
  if (state.dock === 'right') {
    const width = clampDockRightWidth(state.rightWidth, viewport)
    // Full height: the app beside it is pushed left, titlebar included, so nothing sits under it.
    return { left: viewport.width - width, top: 0, width, height: viewport.height }
  }
  return null
}
