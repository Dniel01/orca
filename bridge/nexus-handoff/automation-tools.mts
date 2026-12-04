import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { orcaCliResult } from './orca-cli-call.mts'
import { runTool } from './tool-response.mts'

export function registerAutomationTools(server: McpServer): void {
  server.registerTool(
    'list_automations',
    {
      description: 'List scheduled Orca automations.',
      inputSchema: {}
    },
    async () => runTool(async () => orcaCliResult(['automations', 'list']))
  )

  server.registerTool(
    'create_automation',
    {
      description:
        'Create an automation (`automations create`). Use bot for bot automations; otherwise provider + project or workspace.',
      inputSchema: {
        name: z.string().min(1),
        prompt: z.string().min(1),
        trigger: z
          .string()
          .optional()
          .describe('Preset, cron, or RRULE; default daily 09:00 for provider automations.'),
        bot: z.string().optional(),
        provider: z.string().optional().describe('Agent id when bot is omitted; default codex.'),
        project: z.string().optional(),
        workspace: z.string().optional(),
        extraArgs: z.array(z.string()).optional().describe('Passed as --extra-agent-args=…')
      }
    },
    async ({ name, prompt, trigger, bot, provider, project, workspace, extraArgs }) =>
      runTool(async () => {
        const args = ['automations', 'create', '--name', name, '--prompt', prompt]
        if (bot) {
          args.push('--bot', bot)
          if (trigger) {
            args.push('--trigger', trigger)
          }
        } else {
          args.push('--provider', provider || 'codex')
          args.push('--trigger', trigger || 'daily')
        }
        if (project) {
          args.push('--project', project)
        }
        if (workspace) {
          args.push('--workspace', workspace)
        }
        if (extraArgs?.length) {
          args.push(`--extra-agent-args=${extraArgs.join(' ')}`)
        }
        return orcaCliResult(args)
      })
  )

  server.registerTool(
    'run_automation',
    {
      description: 'Run an automation now (`automations run`).',
      inputSchema: {
        id: z.string().min(1)
      }
    },
    async ({ id }) => runTool(async () => orcaCliResult(['automations', 'run', id]))
  )

  server.registerTool(
    'remove_automation',
    {
      description: 'Remove an automation (`automations remove`). Requires confirm: true.',
      inputSchema: {
        id: z.string().min(1),
        confirm: z.literal(true)
      }
    },
    async ({ id, confirm }) =>
      runTool(async () => {
        if (confirm !== true) {
          throw new Error('confirm must be true')
        }
        return orcaCliResult(['automations', 'remove', id])
      })
  )
}
