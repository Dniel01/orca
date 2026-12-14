import { useSyncExternalStore } from 'react'

/** NeXus: where the terminal panel lives. `floating` is Orca's original window. */
export type TerminalDock = 'bottom' | 'right' | 'floating'

export type TerminalDockState = {
  dock: TerminalDock
  /** Height of the bottom panel, in CSS px. */
  bottomHeight: number
  /** Width of the side panel, in CSS px. */
  rightWidth: number
}

export const TERMINAL_DOCK_STORAGE_KEY = 'nexus-terminal-dock-v1'
export const MIN_DOCK_BOTTOM_HEIGHT = 160
export const MIN_DOCK_RIGHT_WIDTH = 320
// Always leave room for the work above or beside the panel.
export const MIN_DOCK_REMAINING = 160

const DEFAULT_STATE: TerminalDockState = { dock: 'bottom', bottomHeight: 340, rightWidth: 560 }

function isDock(value: unknown): value is TerminalDock {
  return value === 'bottom' || value === 'right' || value === 'floating'
}

function isSize(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

export function parseTerminalDockState(serialized: string | null): TerminalDockState {
  if (!serialized) {
    return DEFAULT_STATE
  }
  try {
    const parsed: unknown = JSON.parse(serialized)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_STATE
    }
    const record = parsed as Record<string, unknown>
    return {
      dock: isDock(record.dock) ? record.dock : DEFAULT_STATE.dock,
      bottomHeight: isSize(record.bottomHeight) ? record.bottomHeight : DEFAULT_STATE.bottomHeight,
      rightWidth: isSize(record.rightWidth) ? record.rightWidth : DEFAULT_STATE.rightWidth
    }
  } catch {
    return DEFAULT_STATE
  }
}

function readStorage(): TerminalDockState {
  try {
    return parseTerminalDockState(
      typeof window === 'undefined' ? null : window.localStorage.getItem(TERMINAL_DOCK_STORAGE_KEY)
    )
  } catch {
    return DEFAULT_STATE
  }
}

let current: TerminalDockState = readStorage()
const listeners = new Set<() => void>()

export function getTerminalDockState(): TerminalDockState {
  return current
}

export function setTerminalDockState(patch: Partial<TerminalDockState>): void {
  const next = { ...current, ...patch }
  if (
    next.dock === current.dock &&
    next.bottomHeight === current.bottomHeight &&
    next.rightWidth === current.rightWidth
  ) {
    return
  }
  current = next
  try {
    window.localStorage.setItem(TERMINAL_DOCK_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage may be full or unavailable; the dock still works for this session.
  }
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTerminalDockState(): TerminalDockState {
  return useSyncExternalStore(subscribe, getTerminalDockState, getTerminalDockState)
}
