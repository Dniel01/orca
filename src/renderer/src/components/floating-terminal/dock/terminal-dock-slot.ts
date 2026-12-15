import { useSyncExternalStore } from 'react'

/** Where the bottom-docked terminal goes: the gap the app leaves for it, measured on screen. */
export type TerminalDockSlot = { left: number; top: number; width: number; height: number }

let slot: TerminalDockSlot | null = null
const listeners = new Set<() => void>()

function sameSlot(a: TerminalDockSlot | null, b: TerminalDockSlot | null): boolean {
  if (a === null || b === null) {
    return a === b
  }
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height
}

export function setTerminalDockSlot(next: TerminalDockSlot | null): void {
  if (sameSlot(slot, next)) {
    return
  }
  slot = next
  for (const listener of listeners) {
    listener()
  }
}

export function getTerminalDockSlot(): TerminalDockSlot | null {
  return slot
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTerminalDockSlot(): TerminalDockSlot | null {
  return useSyncExternalStore(subscribe, getTerminalDockSlot, getTerminalDockSlot)
}
