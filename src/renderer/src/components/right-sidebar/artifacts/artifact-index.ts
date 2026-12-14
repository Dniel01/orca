export const ARTIFACT_ROOT = '.artefactos'
export const ARTIFACT_INDEX = 'index.md'

export const ARTIFACT_KINDS = [
  'plan',
  'decision',
  'ticket',
  'group',
  'review',
  'mockup',
  'animated',
  'file'
] as const

export type ArtifactKind = (typeof ARTIFACT_KINDS)[number]

const KIND_ALIASES: Record<string, ArtifactKind> = {
  plan: 'plan',
  documento: 'plan',
  doc: 'plan',
  spec: 'plan',
  documentation: 'plan',
  documentacion: 'plan',
  documentación: 'plan',
  decision: 'decision',
  decisions: 'decision',
  decisión: 'decision',
  decisiones: 'decision',
  ticket: 'ticket',
  story: 'ticket',
  historia: 'ticket',
  tarea: 'ticket',
  group: 'group',
  grupo: 'group',
  review: 'review',
  revision: 'review',
  revisión: 'review',
  mockup: 'mockup',
  maqueta: 'mockup',
  canvas: 'mockup',
  lienzo: 'mockup',
  html: 'mockup',
  animated: 'animated',
  animado: 'animated',
  file: 'file',
  archivo: 'file'
}

export function parseArtifactKind(value: string): ArtifactKind | null {
  return KIND_ALIASES[value.trim().toLowerCase()] ?? null
}

/** Traycer's ticket states: 0 to do, 1 in progress, 2 done. */
export type ArtifactStatus = 'todo' | 'doing' | 'done'

const STATUS_ALIASES: Record<string, ArtifactStatus> = {
  '0': 'todo',
  todo: 'todo',
  pendiente: 'todo',
  '1': 'doing',
  'in progress': 'doing',
  doing: 'doing',
  'en curso': 'doing',
  '2': 'done',
  done: 'done',
  hecho: 'done',
  hecha: 'done'
}

export type ArtifactIndex = {
  title: string
  kind: ArtifactKind
  bot: string | null
  status: ArtifactStatus | null
  tags: string[]
}

function parseTags(value: string): string[] {
  return value
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((tag) => tag.trim().replace(/^["'#]+|["']$/g, ''))
    .filter((tag) => tag.length > 0)
}

export function parseArtifactIndex(markdown: string, folderName: string): ArtifactIndex {
  const frontmatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  let title = ''
  let kind: ArtifactKind = 'file'
  let bot: string | null = null
  let status: ArtifactStatus | null = null
  let tags: string[] = []
  if (frontmatter) {
    for (const line of frontmatter[1].split(/\r?\n/)) {
      const separator = line.indexOf(':')
      if (separator === -1) {
        continue
      }
      const key = line.slice(0, separator).trim()
      const raw = line.slice(separator + 1).trim()
      const value = raw.replace(/^["']|["']$/g, '')
      if (key === 'title' && value) {
        title = value
      } else if (key === 'type' || key === 'kind') {
        kind = parseArtifactKind(value) ?? kind
      } else if (key === 'bot' && value) {
        bot = value
      } else if (key === 'status') {
        status = STATUS_ALIASES[value.toLowerCase()] ?? null
      } else if (key === 'tags') {
        tags = parseTags(raw)
      }
    }
  }
  if (!title) {
    const heading = markdown.replace(/^---[\s\S]*?---\s*/, '').match(/^#\s+(.+)$/m)
    title = heading?.[1]?.trim() || folderName
  }
  return { title, kind, bot, status: kind === 'ticket' ? status : null, tags }
}

/** A new artifact's index, as agents and the organizer bot write them. */
export function artifactIndexMarkdown(input: {
  title: string
  kind: ArtifactKind
  tags?: readonly string[]
  status?: ArtifactStatus
}): string {
  const lines = ['---', `title: ${input.title}`, `kind: ${input.kind}`]
  if (input.kind === 'ticket') {
    lines.push(`status: ${input.status === 'done' ? 2 : input.status === 'doing' ? 1 : 0}`)
  }
  lines.push(`tags: [${(input.tags ?? []).join(', ')}]`, '---', '', `# ${input.title}`, '')
  return lines.join('\n')
}

export type ArtifactNode<T> = {
  item: T
  children: ArtifactNode<T>[]
}

/** A folder with index.md is the document. Nested folders are the documents inside it. */
export function nestArtifacts<T extends { relativePath: string }>(
  items: readonly T[]
): ArtifactNode<T>[] {
  const nodes: ArtifactNode<T>[] = items.map((item) => ({ item, children: [] }))
  const byDir = new Map(
    nodes.map((node) => [node.item.relativePath.split('/').slice(0, -1).join('/'), node])
  )
  const roots: ArtifactNode<T>[] = []
  for (const node of nodes) {
    const parentDir = node.item.relativePath.split('/').slice(0, -2).join('/')
    const parent = byDir.get(parentDir)
    if (parent && parent !== node) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  }
  return roots
}

/** A home folder's artifacts belong to that bot. Elsewhere, the index names the bot. */
export function artifactBelongsToBot(
  artifact: { bot: string | null; fromBotHome: boolean },
  bot: { id: string; name: string }
): boolean {
  if (artifact.fromBotHome) {
    return true
  }
  const value = artifact.bot?.trim().toLowerCase()
  if (!value) {
    return false
  }
  return value === bot.id.toLowerCase() || value === bot.name.trim().toLowerCase()
}
