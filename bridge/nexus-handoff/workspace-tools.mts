import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { orcaCliResult } from './orca-cli-call.mts'
import { projectWorktree } from './workspace-worktree-projection.mts'
import { runTool } from './tool-response.mts'

const execFileAsync = promisify(execFile)

export function registerWorkspaceTools(server: McpServer): void {
  server.registerTool(
    'list_workspaces',
    {
      description:
        'List NeXus Orca workspaces (git worktrees and folder projects) and the agent threads open in each. Use selector with start_work.',
      inputSchema: {}
    },
    async () =>
      runTool(async () => {
        const result = (await orcaCliResult(['worktree', 'ps', '--limit', '100'])) as {
          worktrees?: Record<string, unknown>[]
          truncated?: boolean
          totalCount?: number
        }
        const worktrees = Array.isArray(result?.worktrees) ? result.worktrees : []
        return {
          workspaces: worktrees.map((row) => projectWorktree(row)),
          truncated: result?.truncated === true,
          totalCount: result?.totalCount ?? worktrees.length
        }
      })
  )

  server.registerTool(
    'list_projects',
    {
      description:
        'Registered repos (`repo list`) and Orca project catalog entries (`project list`) together.',
      inputSchema: {}
    },
    async () =>
      runTool(async () => {
        const [repos, projects] = await Promise.all([
          orcaCliResult(['repo', 'list']),
          orcaCliResult(['project', 'list'])
        ])
        return { repos: compactRows(repos, 'repos'), projects: compactRows(projects, 'projects') }
      })
  )

  server.registerTool(
    'create_project',
    {
      description:
        'Create a folder (default ~/Danny-002/Dev/<name>), optionally `git init`, register with `repo add`, return the new repo selector.',
      inputSchema: {
        name: z.string().min(1).describe('Project folder name.'),
        parentDir: z.string().optional().describe('Parent directory; default ~/Danny-002/Dev.'),
        kind: z.enum(['git', 'folder']).optional().describe('Default git.')
      }
    },
    async ({ name, parentDir, kind }) => {
      return runTool(async () => {
        const projectKind = kind ?? 'git'
        if (name !== path.basename(name) || name === '.' || name === '..') {
          throw new Error('name must be a single folder name, without slashes.')
        }
        const base = parentDir
          ? path.resolve(parentDir.replace(/^~/, os.homedir()))
          : path.join(os.homedir(), 'Danny-002', 'Dev')
        const abs = path.join(base, name)
        await assertCreatableDirectory(abs)
        await fs.mkdir(abs, { recursive: true })
        if (projectKind === 'git') {
          await execFileAsync('git', ['init', '-b', 'main'], { cwd: abs, timeout: 60_000 })
          await execFileAsync('git', ['commit', '--allow-empty', '-m', 'Inicio'], {
            cwd: abs,
            timeout: 60_000
          })
        }
        const added = await orcaCliResult(['repo', 'add', '--path', abs, '--kind', projectKind])
        return { path: abs, kind: projectKind, repo: added }
      })
    }
  )

  server.registerTool(
    'add_project',
    {
      description: 'Register an existing directory with `repo add`.',
      inputSchema: {
        path: z.string().min(1).describe('Absolute or ~ path to the folder/repo.'),
        kind: z.enum(['git', 'folder']).optional().describe('Default git when omitted.')
      }
    },
    async ({ path: folderPath, kind }) =>
      runTool(async () => {
        const abs = path.resolve(folderPath.replace(/^~/, os.homedir()))
        const args = ['repo', 'add', '--path', abs]
        if (kind) {
          args.push('--kind', kind)
        }
        return orcaCliResult(args)
      })
  )

  server.registerTool(
    'create_workspace',
    {
      description:
        'Create an Orca worktree with `worktree create`. Pass project id/name from list_projects. Optional agent launch with prompt.',
      inputSchema: {
        name: z.string().min(1),
        project: z
          .string()
          .min(1)
          .describe(
            'Repo selector from list_projects or create_project: id:<id>, name:<name> or path:<path>.'
          ),
        agent: z.string().optional().describe('Agent id when using prompt; default cursor.'),
        prompt: z.string().optional().describe('First message when starting an agent.'),
        model: z.string().optional(),
        activate: z.boolean().optional().describe('Reveal the workspace in the app.')
      }
    },
    async ({ name, project, agent, prompt, model, activate }) =>
      runTool(async () => {
        const args = ['worktree', 'create', '--name', name, '--repo', project, '--no-parent']
        if (prompt || agent) {
          args.push('--agent', agent || 'cursor', '--surface', 'chat')
          if (prompt) {
            args.push('--prompt', prompt)
          }
          if (model) {
            args.push('--model', model)
          }
        }
        if (activate) {
          args.push('--activate')
        }
        return orcaCliResult(args)
      })
  )

  server.registerTool(
    'open_workspace',
    {
      description: 'Focus a workspace in the app with `worktree activate`.',
      inputSchema: {
        workspace: z.string().min(1).describe('Selector from list_workspaces.')
      }
    },
    async ({ workspace }) =>
      runTool(async () => orcaCliResult(['worktree', 'activate', '--worktree', workspace]))
  )
}

async function assertCreatableDirectory(abs: string): Promise<void> {
  try {
    const entries = await fs.readdir(abs)
    if (entries.length > 0) {
      throw new Error(`Path already exists and is not empty: ${abs}`)
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return
    }
    throw error
  }
}

// Repos carry icons as base64 images; Grok only needs what names and selects them.
function compactRows(listing: unknown, key: string): unknown {
  const rows = (listing as Record<string, unknown> | null)?.[key]
  if (!Array.isArray(rows)) {
    return listing
  }
  return rows.map((row: Record<string, unknown>) => ({
    name: row.displayName ?? row.name ?? null,
    selector: typeof row.id === 'string' ? `id:${row.id}` : null,
    path: row.path ?? null,
    kind: row.kind ?? null
  }))
}
