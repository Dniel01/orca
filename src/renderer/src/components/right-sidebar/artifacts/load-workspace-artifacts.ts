import type { DirEntry } from '../../../../../shared/file-listing/directory-entry'
import { joinPath } from '@/lib/path'
import {
  ARTIFACT_INDEX,
  ARTIFACT_ROOT,
  parseArtifactIndex,
  type ArtifactKind,
  type ArtifactStatus
} from './artifact-index'

const MAX_DEPTH = 6

export type ArtifactSource = {
  worktreeId: string
  projectName: string
  rootPath: string
  connectionId?: string
  /** Every artifact in this folder belongs to the selected bot. */
  fromBotHome?: boolean
}

export type ArtifactRecord = {
  id: string
  title: string
  kind: ArtifactKind
  depth: number
  indexPath: string
  relativePath: string
  worktreeId: string
  projectName: string
  bot: string | null
  fromBotHome: boolean
  status: ArtifactStatus | null
  tags: string[]
  /** The artifact's own folder; its children are the folders inside it. */
  folderPath: string
  /** The folder's `index.html`, shown on the canvas, when it has one. */
  pagePath: string | null
  /** Notes still open in its `.comments/` folder. */
  openNotes: number
  connectionId?: string
}

async function countOpenNotes(folderPath: string, connectionId?: string): Promise<number> {
  const entries = await readDirectory(joinPath(folderPath, '.comments'), connectionId)
  if (!entries) {
    return 0
  }
  const notes = await Promise.all(
    entries
      .filter((entry) => !entry.isDirectory && entry.name.endsWith('.md'))
      .map((entry) =>
        readIndex(joinPath(joinPath(folderPath, '.comments'), entry.name), connectionId)
      )
  )
  return notes.filter((note) => note !== null && /^status:\s*open\s*$/m.test(note)).length
}

async function directoryExists(dirPath: string, connectionId?: string): Promise<boolean> {
  try {
    return await window.api.fs.pathExists({
      filePath: dirPath,
      ...(connectionId ? { connectionId } : {})
    })
  } catch {
    return false
  }
}

async function readDirectory(dirPath: string, connectionId?: string): Promise<DirEntry[] | null> {
  try {
    return await window.api.fs.readDir({
      dirPath,
      ...(connectionId ? { connectionId } : {})
    })
  } catch {
    return null
  }
}

async function readIndex(filePath: string, connectionId?: string): Promise<string | null> {
  try {
    const file = await window.api.fs.readFile({
      filePath,
      ...(connectionId ? { connectionId } : {})
    })
    return file.isBinary ? null : file.content
  } catch {
    return null
  }
}

async function walkFolder(
  source: ArtifactSource,
  dirPath: string,
  segments: string[],
  depth: number,
  found: ArtifactRecord[]
): Promise<void> {
  const entries = await readDirectory(dirPath, source.connectionId)
  if (!entries || depth > MAX_DEPTH) {
    return
  }
  const folderName = segments.at(-1) ?? ARTIFACT_ROOT
  const hasPage = entries.some((entry) => entry.name === 'index.html' && !entry.isDirectory)
  const hasComments = entries.some((entry) => entry.name === '.comments' && entry.isDirectory)
  if (hasPage || entries.some((entry) => entry.name === ARTIFACT_INDEX && !entry.isDirectory)) {
    const relativePath = [ARTIFACT_ROOT, ...segments, ARTIFACT_INDEX].join('/')
    const indexPath = joinPath(source.rootPath, relativePath)
    const markdown = await readIndex(indexPath, source.connectionId)
    const parsed = parseArtifactIndex(markdown ?? '', folderName)
    const kind = markdown === null && hasPage ? 'mockup' : parsed.kind
    if (!found.some((artifact) => artifact.indexPath === indexPath)) {
      found.push({
        id: `${source.worktreeId}:${relativePath}`,
        title: parsed.title,
        kind,
        bot: parsed.bot,
        status: parsed.status,
        tags: parsed.tags,
        folderPath: dirPath,
        pagePath: hasPage ? joinPath(dirPath, 'index.html') : null,
        openNotes: hasComments ? await countOpenNotes(dirPath, source.connectionId) : 0,
        ...(source.connectionId ? { connectionId: source.connectionId } : {}),
        fromBotHome: source.fromBotHome === true,
        depth,
        indexPath,
        relativePath,
        worktreeId: source.worktreeId,
        projectName: source.projectName
      })
    }
  }
  for (const entry of entries) {
    if (!entry.isDirectory || entry.name === '.comments' || entry.name.startsWith('.')) {
      continue
    }
    await walkFolder(
      source,
      joinPath(dirPath, entry.name),
      [...segments, entry.name],
      depth + 1,
      found
    )
  }
}

export async function loadWorkspaceArtifacts(
  sources: readonly ArtifactSource[]
): Promise<ArtifactRecord[]> {
  const found: ArtifactRecord[] = []
  for (const source of sources) {
    const root = joinPath(source.rootPath, ARTIFACT_ROOT)
    if (!(await directoryExists(root, source.connectionId))) {
      continue
    }
    const entries = await readDirectory(root, source.connectionId)
    if (!entries) {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory || entry.name.startsWith('.')) {
        continue
      }
      await walkFolder(source, joinPath(root, entry.name), [entry.name], 0, found)
    }
  }
  return found
}
