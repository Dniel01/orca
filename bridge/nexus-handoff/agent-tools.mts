import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { orcaCliResult } from './orca-cli-call.mts'
import { outsideMailbox } from './outside-caller.mts'
import { WAIT_NEXT } from './reply-tools.mts'
import { saveJob } from './sent-jobs.mts'
import { defaultSubject, runTool } from './tool-response.mts'

/** Follows a thread this client gave work to, so its end is told by wait_for_replies. */
async function followed(sent: unknown, sessionId: unknown, to: string, subject: string) {
  const id = typeof sessionId === 'string' ? sessionId.replace(/^orca_session_id:/, '') : ''
  if (!outsideMailbox() || !id || id.startsWith('term_')) {
    return sent
  }
  await saveJob({ id, kind: 'agent', to, subject, sentAt: Date.now() })
  return { ...(sent as object), next: WAIT_NEXT }
}

export function registerAgentTools(server: McpServer): void {
  server.registerTool(
    'list_agents',
    {
      description:
        'List agent threads Corner knows about. Pass a workspace selector from list_workspaces to limit the list.',
      inputSchema: {
        worktree: z.string().optional().describe('Workspace selector from list_workspaces.')
      }
    },
    async ({ worktree }) =>
      runTool(async () => {
        const args = ['agent', 'list']
        if (worktree) {
          args.push('--worktree', worktree)
        }
        return orcaCliResult(args)
      })
  )

  server.registerTool(
    'list_installed_agents',
    {
      description: 'Agent CLIs installed on this host (`agent installed`).',
      inputSchema: {}
    },
    async () => runTool(async () => orcaCliResult(['agent', 'installed']))
  )

  server.registerTool(
    'start_work',
    {
      description:
        'Hand a ready idea to Corner: open a new agent thread in a workspace and give it the prompt. Returns the new thread’s orca_session_id. Follow with wait_for_replies: it tells you when the agent finishes or stops.',
      inputSchema: {
        worktree: z.string().describe('Workspace selector from list_workspaces.'),
        prompt: z
          .string()
          .min(1)
          .describe('The idea, ready to build, as the agent’s first message.'),
        agent: z
          .string()
          .optional()
          .describe('Agent id from list_installed_agents. Omit for default (cursor).'),
        model: z.string().optional().describe('Optional provider model id for this launch.')
      }
    },
    async ({ worktree, prompt, agent, model }) =>
      runTool(async () => {
        const args = [
          'agent',
          'launch',
          '--agent',
          agent || 'cursor',
          '--worktree',
          worktree,
          '--surface',
          'chat',
          '--prompt',
          prompt
        ]
        if (model) {
          args.push('--model', model)
        }
        const started = (await orcaCliResult(args)) as Record<string, unknown>
        return followed(
          started,
          started.orcaSessionId ?? started.orca_session_id ?? started.sessionId,
          agent || 'cursor',
          defaultSubject(prompt)
        )
      })
  )

  server.registerTool(
    'read_thread',
    {
      description:
        'Read what an agent thread in Corner has said. sessionId is orca_session_id:… from start_work or list_agents.',
      inputSchema: {
        sessionId: z.string().describe('orca_session_id:… of the thread.'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe('How many newest entries. Default 20.')
      }
    },
    async ({ sessionId, limit }) =>
      runTool(async () => {
        const args = ['agent', 'read', sessionId]
        if (limit) {
          args.push('--limit', String(limit))
        }
        return orcaCliResult(args)
      })
  )

  server.registerTool(
    'message_agent',
    {
      description:
        'Send Orca mail to another agent session with `orchestration send` (--type handoff).',
      inputSchema: {
        sessionId: z.string().describe('Terminal handle or orca_session_id:… of the receiver.'),
        text: z.string().min(1),
        subject: z.string().optional().describe('Defaults to the first words of text.')
      }
    },
    async ({ sessionId, text, subject }) =>
      runTool(async () => {
        const about = defaultSubject(text, subject)
        const sent = await orcaCliResult([
          'orchestration',
          'send',
          '--to',
          sessionId,
          '--type',
          'handoff',
          '--subject',
          about,
          '--body',
          text
        ])
        return followed(sent, sessionId, 'agent', about)
      })
  )

  server.registerTool(
    'search_sessions',
    {
      description: 'Search Orca conversations and workspace content via `orca search`.',
      inputSchema: {
        query: z.string().min(1),
        limit: z.number().int().min(1).max(50).optional().describe('Default 20.')
      }
    },
    async ({ query, limit }) =>
      runTool(async () => {
        const args = ['search', query]
        if (limit) {
          args.push('--limit', String(limit))
        }
        return orcaCliResult(args)
      })
  )
}
