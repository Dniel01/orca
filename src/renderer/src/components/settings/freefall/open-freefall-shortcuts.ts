const EVENT = 'freefall-open-shortcuts'

let pending = false

/** The mascot asked for Ajustes › Ghost › Atajos. The pane may not be on screen yet. */
export function requestFreefallShortcuts(): void {
  pending = true
  window.dispatchEvent(new CustomEvent(EVENT))
}

/** True once, for the pane that is about to scroll to the shortcut group. */
export function takeFreefallShortcutsScroll(): boolean {
  if (!pending) {
    return false
  }
  pending = false
  return true
}

export function subscribeFreefallShortcuts(listener: () => void): () => void {
  const onEvent = (): void => listener()
  window.addEventListener(EVENT, onEvent)
  return () => window.removeEventListener(EVENT, onEvent)
}
