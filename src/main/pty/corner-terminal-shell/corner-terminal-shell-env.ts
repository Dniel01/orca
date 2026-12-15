import { basename, join } from 'node:path'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../shared/workspace/identity/floating-workspace-id'
import { CORNER_USER_ZDOTDIR_ENV } from '../../../shared/terminal-assist/corner-shell-protocol'
import { resolveInheritedZdotdir } from '../shell-startup/zsh-wrapper-dir-ownership'
import { writeShellWrapperFiles } from '../shell-startup/shell-wrapper-file-writer'
import { buildCornerZshFiles } from './corner-zsh-files'

/**
 * Points a panel terminal's zsh at Corner's startup folder, which loads the user's own files first.
 * It travels in the spawn's environment so a terminal host kept from an older build honours it too.
 */
export function applyCornerTerminalShellEnv(
  env: Record<string, string> | undefined,
  args: {
    worktreeId: string | undefined
    shell: string | undefined
    userDataPath: string
    hostEnv?: Record<string, string | undefined>
  }
): void {
  if (!env || args.worktreeId !== FLOATING_TERMINAL_WORKTREE_ID || process.platform === 'win32') {
    return
  }
  const hostEnv = args.hostEnv ?? process.env
  if (basename(args.shell || env.SHELL || hostEnv.SHELL || '/bin/zsh') !== 'zsh') {
    return
  }
  const dir = join(args.userDataPath, 'corner-terminal', 'zsh')
  if (!writeShellWrapperFiles(buildCornerZshFiles(dir), '[corner-terminal]')) {
    return
  }
  const userZdotdir = resolveInheritedZdotdir({ ...hostEnv, ...env })
  if (userZdotdir && userZdotdir !== dir) {
    env[CORNER_USER_ZDOTDIR_ENV] = userZdotdir
  }
  env.ZDOTDIR = dir
}
