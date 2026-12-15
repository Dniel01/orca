import type { PaneManagerOptions } from '@/lib/pane-manager/pane-manager-types'
import { installTerminalAssist } from './install-terminal-assist'
import { followActiveProject } from './follow-active-project'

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
      const getCwd = async (): Promise<string> => {
        // OSC 7 is instant when the shell reports it; otherwise ask the pty for its folder.
        const known = options.getCwd(pane.id)
        if (known) {
          return known
        }
        const ptyId = options.getPtyId(pane.id)
        return ptyId ? await window.api.pty.getCwd(ptyId) : ''
      }
      const cleanups: (() => void)[] = []
      try {
        cleanups.push(
          installTerminalAssist({ terminal: pane.terminal, container: pane.container, getCwd })
        )
      } catch (error) {
        // Suggestions are extra: a failure here must never break the terminal itself.
        console.warn('[terminal-assist] could not attach', error)
      }
      try {
        cleanups.push(
          followActiveProject({
            terminal: pane.terminal,
            getPtyId: () => options.getPtyId(pane.id),
            getCwd
          })
        )
      } catch (error) {
        console.warn('[terminal-assist] could not follow the active project', error)
      }
      disposers.set(pane.id, () => {
        for (const cleanup of cleanups) {
          cleanup()
        }
      })
      return result
    },
    onPaneClosed: (paneId, closedPane) => {
      disposers.get(paneId)?.()
      disposers.delete(paneId)
      handlers.onPaneClosed(paneId, closedPane)
    }
  }
}
