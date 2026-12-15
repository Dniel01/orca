import type { Terminal } from '@xterm/xterm'
import { useAppStore } from '@/store/index'
import { isShellProcess } from '../../../../shared/agent-status/process/shell-process-detection'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../shared/workspace/identity/floating-workspace-id'
import {
  buildSilentGo,
  CORNER_SHELL_BUSY,
  CORNER_SHELL_READY,
  CORNER_SHELL_STATE_OSC,
  CORNER_START_DIR_ENV
} from '../../../../shared/terminal-assist/corner-shell-protocol'

type FollowInput = {
  terminal: Terminal
  getPtyId: () => string | null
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

/** A panel terminal starts in the project you are in, so there is nothing to type once it opens. */
export function cornerStartDirEnv(
  worktreeId: string,
  state: ProjectPathState
): Record<string, string> {
  const path = worktreeId === FLOATING_TERMINAL_WORKTREE_ID ? selectActiveProjectPath(state) : null
  return path ? { [CORNER_START_DIR_ENV]: path } : {}
}

const STORAGE_KEY = 'corner-terminal-shells'
const MAX_REMEMBERED = 40

type KnownShell = {
  id: string
  /** Last seen waiting at Corner's own prompt. */
  ready: boolean
  /** The project it was last put in; it moves again only when the project is another one. */
  project: string | null
}

/**
 * Kept across restarts because a terminal outlives the window, and a shell without Corner's prompt
 * (an older tab, bash) would print the folder message as text.
 */
function readShells(): KnownShell[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter((shell): shell is KnownShell => typeof shell?.id === 'string')
      : []
  } catch {
    return []
  }
}

function rememberShell(shell: KnownShell): void {
  const rest = readShells().filter((known) => known.id !== shell.id)
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([...rest, shell].slice(-MAX_REMEMBERED))
    )
  } catch {
    // Without storage the terminal just stays where it is.
  }
}

const MOUNT_RETRY_MS = 250
const MOUNT_RETRIES = 12

/**
 * NeXus: the terminal follows the project you are in. When the project changes, the shell moves there
 * by itself: no `cd` on screen, none in the history. If a command is running it moves once it ends,
 * and if the panel was closed it moves when it opens.
 */
export function followActiveProject(input: FollowInput): () => void {
  let disposed = false
  const startProject = selectActiveProjectPath(useAppStore.getState())
  let project = startProject
  let retry: ReturnType<typeof setTimeout> | null = null

  const go = async (): Promise<void> => {
    const ptyId = input.getPtyId()
    const path = project
    const shell = readShells().find((known) => known.id === ptyId)
    if (disposed || !path || !ptyId || !shell?.ready || shell.project === path) {
      return
    }
    const foreground = await window.api.pty.getForegroundProcess(ptyId).catch(() => null)
    if (disposed || project !== path || !foreground || !isShellProcess(foreground)) {
      return
    }
    const current = readShells().find((known) => known.id === ptyId)
    if (!current?.ready || current.project === path) {
      return
    }
    rememberShell({ ...current, project: path })
    const message = buildSilentGo(path)
    if (message) {
      // Straight to the shell: going through the terminal would count as the user typing.
      window.api.pty.write(ptyId, message, 'launch')
    }
  }

  const stateDisposable = input.terminal.parser.registerOscHandler(
    CORNER_SHELL_STATE_OSC,
    (data) => {
      const ptyId = input.getPtyId()
      if (ptyId && (data === CORNER_SHELL_READY || data === CORNER_SHELL_BUSY)) {
        const known = readShells().find((shell) => shell.id === ptyId)
        const ready = data === CORNER_SHELL_READY
        // A shell seen for the first time was just started in the project of that moment.
        rememberShell({ id: ptyId, ready, project: known ? known.project : startProject })
        if (ready) {
          void go()
        }
      }
      return true
    }
  )

  const unsubscribe = useAppStore.subscribe((state) => {
    const next = selectActiveProjectPath(state)
    if (next !== project) {
      project = next
      void go()
    }
  })

  // A reopened panel gets its terminal back a moment after it mounts.
  const goWhenAttached = (attempt: number): void => {
    retry = null
    if (input.getPtyId()) {
      void go()
    } else if (attempt < MOUNT_RETRIES) {
      retry = setTimeout(() => goWhenAttached(attempt + 1), MOUNT_RETRY_MS)
    }
  }
  goWhenAttached(0)

  return () => {
    disposed = true
    if (retry) {
      clearTimeout(retry)
    }
    unsubscribe()
    stateDisposable.dispose()
  }
}
