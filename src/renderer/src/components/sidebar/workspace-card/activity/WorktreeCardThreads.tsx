import React from 'react'
import WorktreeCardAgents from './WorktreeCardAgents'
import { useIsWorktreePickingSendTarget } from './use-worktree-agent-send-targets'
import { useWorktreeThreadsFolded } from './worktree-threads-fold'

/** A card's thread list, hidden while its branch is folded unless a thread must be picked from it. */
export function WorktreeCardThreads({
  threadsFoldable,
  ...props
}: Omit<React.ComponentProps<typeof WorktreeCardAgents>, 'withoutSummary'> & {
  threadsFoldable: boolean
}): React.JSX.Element | null {
  const { worktreeId, executionHostId } = props
  const folded = useWorktreeThreadsFolded(worktreeId, executionHostId, threadsFoldable)
  const picking = useIsWorktreePickingSendTarget(worktreeId, folded)
  return folded && !picking ? null : (
    <WorktreeCardAgents {...props} withoutSummary={threadsFoldable} />
  )
}
