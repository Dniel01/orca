import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { orcaCliResult } from './orca-cli-call.mts'
import { runTool } from './tool-response.mts'

export function registerArtifactTools(server: McpServer): void {
  server.registerTool(
    'share_artifact',
    {
      description: 'Publish a local HTML or Markdown file via `artifacts share`.',
      inputSchema: {
        file: z.string().min(1).describe('Path to .html, .htm, .md, or .markdown.')
      }
    },
    async ({ file }) => runTool(async () => orcaCliResult(['artifacts', 'share', file]))
  )

  server.registerTool(
    'list_artifacts',
    {
      description: 'List artifacts published from this Orca account.',
      inputSchema: {}
    },
    async () => runTool(async () => orcaCliResult(['artifacts', 'list']))
  )
}
