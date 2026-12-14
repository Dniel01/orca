// NeXus: what Grok needs to follow the owner's way of working: each project's artifacts tree
// (specs, decisions, tickets, mockups), the notes on a mockup (the owner's and clients'), and the
// client-sharing command. Read straight from the project folder on this Mac.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import {
  ARTIFACT_KINDS,
  artifactIndexMarkdown,
  parseArtifactIndex
} from '../../src/renderer/src/components/right-sidebar/artifacts/artifact-index.ts'
import { runTool } from './tool-response.mts'

const ROOT = '.artefactos'
const run = promisify(execFile)

type Row = {
  path: string
  title: string
  kind: string
  status: string | null
  tags: string[]
  hasMockup: boolean
  openNotes: number
  children: Row[]
}

function frontmatter(text: string): Record<string, string> {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
  return Object.fromEntries(
    block
      .split(/\r?\n/)
      .map((line) => [
        line.slice(0, line.indexOf(':')).trim(),
        line
          .slice(line.indexOf(':') + 1)
          .trim()
          .replace(/^["']|["']$/g, '')
      ])
      .filter(([key]) => key)
  )
}

async function notesIn(folder: string) {
  const dir = join(folder, '.comments')
  if (!existsSync(dir)) {
    return []
  }
  const names = (await readdir(dir)).filter((name) => name.endsWith('.md'))
  return Promise.all(
    names.map(async (name) => {
      const text = await readFile(join(dir, name), 'utf8')
      const fields = frontmatter(text)
      const body = [...text.matchAll(/<comment[^>]*>([\s\S]*?)<\/comment>/g)]
        .map((m) => m[1]?.trim())
        .join('\n\n')
      return {
        file: name,
        status: fields.status === 'resolved' ? 'resolved' : 'open',
        from: fields.from === 'client' ? 'client' : 'owner',
        author: fields.author ?? '',
        element: fields.element ?? '',
        text: body || text.replace(/^---[\s\S]*?---\s*/, '').trim()
      }
    })
  )
}

async function walk(project: string, folder: string, depth: number): Promise<Row[]> {
  if (depth > 6 || !existsSync(folder)) {
    return []
  }
  const entries = await readdir(folder, { withFileTypes: true })
  const rows: Row[] = []
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) {
      continue
    }
    const dir = join(folder, entry.name)
    const files = await readdir(dir)
    const children = await walk(project, dir, depth + 1)
    const hasCard = files.includes('index.md')
    const hasMockup = files.includes('index.html')
    if (!hasCard && !hasMockup) {
      rows.push(...children)
      continue
    }
    const card = parseArtifactIndex(
      hasCard ? await readFile(join(dir, 'index.md'), 'utf8') : '',
      entry.name
    )
    const notes = await notesIn(dir)
    rows.push({
      path: relative(project, dir).split(sep).join('/'),
      title: card.title,
      kind: !hasCard && hasMockup ? 'mockup' : card.kind,
      status: card.status,
      tags: card.tags,
      hasMockup,
      openNotes: notes.filter((note) => note.status === 'open').length,
      children
    })
  }
  return rows
}

function insideArtifacts(project: string, path: string): string {
  const root = resolve(project, ROOT)
  const full = resolve(project, path)
  if (full !== root && !full.startsWith(`${root}${sep}`)) {
    throw new Error(`Only folders inside ${ROOT}/ of the project.`)
  }
  return full
}

function slug(title: string): string {
  return (
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'artefacto'
  )
}

const SHARE_SCRIPT = join(homedir(), '.orca', 'bin', 'nexus-maquetas.mjs')

export function registerProjectArtifactTools(server: McpServer): void {
  const project = z
    .string()
    .min(1)
    .describe('Absolute path of the project folder (from list_projects).')

  server.registerTool(
    'project_artifacts',
    {
      description:
        'The project’s artifacts tree, Traycer style: specs, decisions, tickets (status todo/doing/done), groups, reviews, mockups, files; each with tags and its open notes. Read it before planning: decisions there are the owner’s.',
      inputSchema: { project }
    },
    async ({ project: root }) =>
      runTool(async () => ({ root: ROOT, tree: await walk(root, join(root, ROOT), 0) }))
  )

  server.registerTool(
    'create_artifact',
    {
      description:
        'Add an artifact (a folder with its index.md card) to the project, at the top or inside another artifact. Never overwrites.',
      inputSchema: {
        project,
        title: z.string().min(1).max(200),
        kind: z.enum(ARTIFACT_KINDS),
        parent: z
          .string()
          .optional()
          .describe('Path of the parent artifact, e.g. .artefactos/web.'),
        tags: z.array(z.string()).optional(),
        body: z.string().optional().describe('Markdown under the title.')
      }
    },
    async ({ project: root, title, kind, parent, tags, body }) =>
      runTool(async () => {
        const base = insideArtifacts(root, parent ?? ROOT)
        await mkdir(base, { recursive: true })
        let folder = join(base, slug(title))
        for (let n = 2; existsSync(folder); n += 1) {
          folder = join(base, `${slug(title)}-${n}`)
        }
        await mkdir(folder)
        const card = artifactIndexMarkdown({ title, kind, tags: tags ?? [] })
        await writeFile(join(folder, 'index.md'), body ? `${card}\n${body}\n` : card)
        return { created: relative(root, folder).split(sep).join('/') }
      })
  )

  server.registerTool(
    'mockup_notes',
    {
      description:
        'The notes pinned on a mockup: the owner’s from the canvas and clients’ from shared links (from: client). Clients only comment; plan changes with the owner before applying them.',
      inputSchema: {
        project,
        mockup: z.string().min(1).describe('Mockup folder, e.g. .artefactos/inicio.')
      }
    },
    async ({ project: root, mockup }) => runTool(async () => notesIn(insideArtifacts(root, mockup)))
  )

  server.registerTool(
    'share_mockup_with_client',
    {
      description:
        'Email a mockup to clients: each gets a personal link where they can only comment. Only when the owner asked, with the emails they gave.',
      inputSchema: {
        project,
        mockup: z.string().min(1),
        emails: z.array(z.string().email()).min(1),
        note: z.string().max(2000).optional()
      }
    },
    async ({ project: root, mockup, emails, note }) =>
      runTool(async () => {
        const folder = insideArtifacts(root, mockup)
        const args = [
          SHARE_SCRIPT,
          'compartir',
          folder,
          ...emails,
          ...(note ? ['--nota', note] : [])
        ]
        const { stdout } = await run('node', args, { timeout: 120_000 })
        return JSON.parse(stdout)
      })
  )

  server.registerTool(
    'bring_client_notes',
    {
      description: 'Bring clients’ notes on a shared mockup into the project, beside the mockup.',
      inputSchema: { project, mockup: z.string().min(1) }
    },
    async ({ project: root, mockup }) =>
      runTool(async () => {
        const { stdout } = await run(
          'node',
          [SHARE_SCRIPT, 'notas', insideArtifacts(root, mockup)],
          {
            timeout: 120_000
          }
        )
        return JSON.parse(stdout)
      })
  )
}
