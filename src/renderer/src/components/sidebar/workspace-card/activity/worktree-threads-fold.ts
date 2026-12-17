import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { composeWorktreeHostIdentity } from '../../../../../../shared/worktree/host-qualified-identity'
import { useAppStore } from '@/store'
import { useAppStoreKeyWhen } from '@/store/use-app-store-keys'

// Kept with the sidebar's other folds, so a branch stays folded across restarts.
function threadsFoldKey(worktreeId: string, hostId: ExecutionHostId | undefined): string {
  return `threads:${composeWorktreeHostIdentity(hostId ?? 'local', worktreeId)}`
}

/** Whether the branch hides its threads. PR focused (v1) cards only; Minimal folds behind its mark stack. */
export function useWorktreeThreadsFolded(
  worktreeId: string,
  hostId: ExecutionHostId | undefined,
  enabled = true
): boolean {
  const key = threadsFoldKey(worktreeId, hostId)
  return useAppStoreKeyWhen(enabled, 'collapsedGroups', (groups) => groups.has(key), false)
}

export function toggleWorktreeThreadsFold(
  worktreeId: string,
  hostId: ExecutionHostId | undefined
): void {
  useAppStore.getState().toggleCollapsedGroup(threadsFoldKey(worktreeId, hostId))
}

export function unfoldWorktreeThreads(
  worktreeId: string,
  hostId: ExecutionHostId | undefined
): void {
  if (useAppStore.getState().collapsedGroups.has(threadsFoldKey(worktreeId, hostId))) {
    toggleWorktreeThreadsFold(worktreeId, hostId)
  }
}
