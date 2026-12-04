import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'
import { orcaCliResult } from './orca-cli-call.mts'
import { runTool } from './tool-response.mts'

export function registerAppViewTools(server: McpServer): void {
  server.registerTool(
    'open_browser_tab',
    {
      description: 'Open a URL in the workspace browser (`tab create`).',
      inputSchema: {
        url: z.string().min(1),
        workspace: z.string().optional().describe('Worktree selector.'),
        focus: z.boolean().optional().describe('Switch the visible tab when true.')
      }
    },
    async ({ url, workspace, focus }) =>
      runTool(async () => {
        const args = ['tab', 'create', '--url', url]
        if (workspace) {
          args.push('--worktree', workspace)
        }
        if (focus) {
          args.push('--focus')
        }
        return orcaCliResult(args)
      })
  )

  server.registerTool(
    'browser_snapshot',
    {
      description:
        'Accessibility snapshot, with element refs, of the active browser tab (`snapshot --interactive`). Pass workspace to pick that workspace’s browser.',
      inputSchema: {
        workspace: z.string().optional().describe('Worktree selector.')
      }
    },
    async ({ workspace }) =>
      runTool(async () => orcaCliResult(['snapshot', '--interactive', ...worktreeFlag(workspace)]))
  )

  server.registerTool(
    'browser_screenshot',
    {
      description:
        'PNG screenshot of the active browser tab, saved to a file; returns its path. Pass workspace to pick that workspace’s browser.',
      inputSchema: {
        workspace: z.string().optional().describe('Worktree selector.')
      }
    },
    async ({ workspace }) =>
      runTool(async () => {
        const shot = (await orcaCliResult([
          'screenshot',
          '--format',
          'png',
          ...worktreeFlag(workspace)
        ])) as { data?: string; format?: string }
        if (!shot?.data) {
          throw new Error('Orca returned no image.')
        }
        const file = path.join(os.tmpdir(), `nexus-orca-shot-${Date.now()}.${shot.format ?? 'png'}`)
        await fs.writeFile(file, Buffer.from(shot.data, 'base64'))
        return { path: file }
      })
  )

  server.registerTool(
    'open_file',
    {
      description: 'Open a file in the Orca editor (`file open`).',
      inputSchema: {
        path: z.string().min(1).describe('File path relative to workspace or absolute.'),
        workspace: z.string().optional(),
        focus: z.boolean().optional()
      }
    },
    async ({ path: filePath, workspace, focus }) =>
      runTool(async () => {
        const args = ['file', 'open', filePath]
        if (workspace) {
          args.push('--worktree', workspace)
        }
        if (focus) {
          args.push('--focus')
        }
        return orcaCliResult(args)
      })
  )
}

function worktreeFlag(workspace?: string): string[] {
  return workspace ? ['--worktree', workspace] : []
}
