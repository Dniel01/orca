// Apart from bot-projects-filter, which the workspace activation imports: the bot lookup here imports that in turn.
import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { followBotProjects, leaveBotProjectsFor } from './bot-projects-filter'
import { useBotForWorkspace } from './bot-workspace'

/** Follows the bot in front. Opening a branch of one of its projects keeps it; anything else lets go. */
export function useFollowSelectedBot(): void {
  const workspaceKey = useAppStore((s) => s.activeWorkspaceKey)
  const worktreeId = useAppStore((s) => s.activeWorktreeId)
  const selected = useBotForWorkspace(workspaceKey ?? worktreeId)
  useEffect(() => {
    if (selected) {
      followBotProjects(selected)
    } else if (worktreeId) {
      leaveBotProjectsFor(worktreeId)
    }
  }, [selected, worktreeId])
}
