import { clipInline } from './tool-response.mts'

export function workspaceSelector(worktree: { worktreeId?: string; path?: string }): string {
  const id = typeof worktree.worktreeId === 'string' ? worktree.worktreeId : ''
  if (id.startsWith('folder:')) {
    return id
  }
  return typeof worktree.path === 'string' && worktree.path ? `path:${worktree.path}` : id
}

function projectAgent(agent: Record<string, unknown>) {
  const orcaSessionId = typeof agent.orcaSessionId === 'string' ? agent.orcaSessionId : undefined
  const address = typeof agent.address === 'string' ? agent.address : undefined
  const activity =
    agent.activity && typeof agent.activity === 'object'
      ? (agent.activity as Record<string, unknown>)
      : undefined
  return {
    sessionId: address || (orcaSessionId ? `orca_session_id:${orcaSessionId}` : null),
    state: agent.state ?? activity?.status ?? null,
    agent: agent.agentType ?? null,
    title: activity?.title || agent.conversationName || null,
    last: clipInline(agent.lastAssistantMessage)
  }
}

export function projectWorktree(worktree: Record<string, unknown>) {
  const agents = Array.isArray(worktree.agents) ? worktree.agents : []
  return {
    name: worktree.displayName || worktree.repo || worktree.path,
    selector: workspaceSelector(worktree as { worktreeId?: string; path?: string }),
    path: worktree.path ?? null,
    branch: worktree.branch || null,
    bot: worktree.bot ?? null,
    status: worktree.status ?? null,
    agents: agents.map((entry) => projectAgent(entry as Record<string, unknown>))
  }
}
