import type { PaneManagerOptions } from '@/lib/pane-manager/pane-manager-types'
import { installTerminalAssist } from './install-terminal-assist'

type PaneHandlers = Required<Pick<PaneManagerOptions, 'onPaneCreated' | 'onPaneClosed'>>

/** Wraps a terminal's pane handlers so each new shell pane gets command suggestions, and loses them on close. */
export function attachTerminalAssistToPane(
  handlers: PaneHandlers,
  options: {
    enabled: boolean
    getCwd: (paneId: number) => string
    getPtyId: (paneId: number) => string | null
  }
): PaneHandlers {
  if (!options.enabled) {
    return handlers
  }
  const disposers = new Map<number, () => void>()
  return {
    onPaneCreated: (pane, spawnHints) => {
      const result = handlers.onPaneCreated(pane, spawnHints)
      disposers.get(pane.id)?.()
      try {
        disposers.set(
          pane.id,
          installTerminalAssist({
            terminal: pane.terminal,
            container: pane.container,
            getCwd: async () => {
              // OSC 7 is instant when the shell reports it; otherwise ask the pty for its folder.
              const known = options.getCwd(pane.id)
              if (known) {
                return known
              }
              const ptyId = options.getPtyId(pane.id)
              return ptyId ? await window.api.pty.getCwd(ptyId) : ''
            }
          })
        )
      } catch (error) {
        // Suggestions are extra: a failure here must never break the terminal itself.
        console.warn('[terminal-assist] could not attach', error)
      }
      return result
    },
    onPaneClosed: (paneId, closedPane) => {
      disposers.get(paneId)?.()
      disposers.delete(paneId)
      handlers.onPaneClosed(paneId, closedPane)
    }
  }
}
