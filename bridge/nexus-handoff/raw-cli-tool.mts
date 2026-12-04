import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { orcaCliResult } from './orca-cli-call.mts'
import { runTool } from './tool-response.mts'

export function registerRawCliTool(server: McpServer): void {
  server.registerTool(
    'orca_cli',
    {
      description:
        'Run any Orca CLI command not covered by a dedicated tool. Args are passed after `orca` with --json appended.',
      inputSchema: {
        args: z
          .array(z.string())
          .min(1)
          .describe('CLI tokens after orca, e.g. ["worktree","current"].')
      }
    },
    async ({ args }) => runTool(async () => orcaCliResult(args))
  )
}
