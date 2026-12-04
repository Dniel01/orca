export const ARTIFACT_ROOT = '.artefactos'
export const ARTIFACT_INDEX = 'index.md'

export const ARTIFACT_KINDS = [
  'plan',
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
  ticket: 'ticket',
  group: 'group',
  grupo: 'group',
  review: 'review',
  revision: 'review',
  revisión: 'review',
  mockup: 'mockup',
  maqueta: 'mockup',
  animated: 'animated',
  animado: 'animated',
  file: 'file',
  archivo: 'file'
}

export function parseArtifactKind(value: string): ArtifactKind | null {
  return KIND_ALIASES[value.trim().toLowerCase()] ?? null
}

export function parseArtifactIndex(
  markdown: string,
  folderName: string
): { title: string; kind: ArtifactKind; bot: string | null } {
  const frontmatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  let title = ''
  let kind: ArtifactKind = 'file'
  let bot: string | null = null
  if (frontmatter) {
    for (const line of frontmatter[1].split(/\r?\n/)) {
      const separator = line.indexOf(':')
      if (separator === -1) {
        continue
      }
      const key = line.slice(0, separator).trim()
      const value = line
        .slice(separator + 1)
        .trim()
        .replace(/^["']|["']$/g, '')
      if (key === 'title' && value) {
        title = value
      }
      if (key === 'type') {
        kind = parseArtifactKind(value) ?? kind
      }
      if (key === 'bot' && value) {
        bot = value
      }
    }
  }
  if (!title) {
    const heading = markdown.replace(/^---[\s\S]*?---\s*/, '').match(/^#\s+(.+)$/m)
    title = heading?.[1]?.trim() || folderName
  }
  return { title, kind, bot }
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
