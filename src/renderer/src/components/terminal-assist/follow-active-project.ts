import type { Terminal } from '@xterm/xterm'
import { useAppStore } from '@/store/index'
import { isShellProcess } from '../../../../shared/agent-status/process/shell-process-detection'

type FollowInput = {
  terminal: Terminal
  getPtyId: () => string | null
  getCwd: () => Promise<string>
}

type ProjectPathState = {
  activeWorktreeId?: string | null
  getKnownWorktreeById?: (id: string) => { path?: string } | undefined
}

export function selectActiveProjectPath(state: ProjectPathState): string | null {
  const id = state.activeWorktreeId
  if (!id || !state.getKnownWorktreeById) {
    return null
  }
  const path = state.getKnownWorktreeById(id)?.path
  return typeof path === 'string' && path.length > 0 ? path : null
}

/** POSIX single-quote so any folder name reaches `cd` intact. */
export function shellQuote(path: string): string {
  return `'${path.replace(/'/g, `'\\''`)}'`
}

/** The line NeXus types for the user; the leading space keeps it out of shell history where the shell allows it. */
export function buildCdLine(path: string): string {
  return ` cd -- ${shellQuote(path)}\r`
}

const READY_DELAY_MS = 350
const PTY_RETRY_MS = 250
const PTY_RETRIES = 12

/**
 * NeXus: the terminal follows the project you are in. When the active project changes (and once when
 * the tab opens) it types `cd <project>` for you — but only when the shell is idle at an empty prompt,
 * so it never interrupts a running command or a half-typed line.
 */
export function followActiveProject(input: FollowInput): () => void {
  const { terminal } = input
  let disposed = false
  let typing = false
  let lastPath = selectActiveProjectPath(useAppStore.getState())
  const timers = new Set<ReturnType<typeof setTimeout>>()

  const later = (fn: () => void, ms: number): void => {
    const timer = setTimeout(() => {
      timers.delete(timer)
      fn()
    }, ms)
    timers.add(timer)
  }

  // Track whether the user has something typed on the prompt; Enter, Ctrl-C and Ctrl-U clear it.
  const dataDisposable = terminal.onData((data) => {
    if (data.startsWith('\x1b[') && data.endsWith('R') && /^\d+;\d+$/.test(data.slice(2, -1))) {
      return // cursor position reply, not typing
    }
    if (data.includes('\r') || data.includes('\x03') || data.includes('\x15')) {
      typing = false
      return
    }
    if (data === '\x7f' || data === '\b') {
      return // backspace keeps whatever state we had; an empty line stays empty
    }
    typing = true
  })

  const shellIsIdle = async (ptyId: string): Promise<boolean> => {
    try {
      const foreground = await window.api.pty.getForegroundProcess(ptyId)
      if (foreground) {
        return isShellProcess(foreground)
      }
      return !(await window.api.pty.hasChildProcesses(ptyId))
    } catch {
      return false
    }
  }

  const tryCd = async (path: string | null, attempt = 0): Promise<void> => {
    if (disposed || !path || path !== lastPath) {
      return
    }
    const ptyId = input.getPtyId()
    if (!ptyId) {
      if (attempt < PTY_RETRIES) {
        later(() => void tryCd(path, attempt + 1), PTY_RETRY_MS)
      }
      return
    }
    if (typing || terminal.buffer.active.type === 'alternate') {
      return
    }
    if (!(await shellIsIdle(ptyId))) {
      return
    }
    const cwd = await input.getCwd().catch(() => '')
    if (disposed || typing || path !== lastPath || cwd === path) {
      return
    }
    terminal.input(buildCdLine(path))
  }

  const unsubscribe = useAppStore.subscribe((state) => {
    const next = selectActiveProjectPath(state)
    if (next !== lastPath) {
      lastPath = next
      void tryCd(next)
    }
  })

  later(() => void tryCd(lastPath), READY_DELAY_MS)

  return () => {
    disposed = true
    unsubscribe()
    dataDisposable.dispose()
    for (const timer of timers) {
      clearTimeout(timer)
    }
    timers.clear()
  }
}
