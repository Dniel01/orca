import type { DirEntry } from '../../../../../shared/file-listing/directory-entry'
import { joinPath } from '@/lib/path'
import {
  ARTIFACT_INDEX,
  ARTIFACT_ROOT,
  parseArtifactIndex,
  type ArtifactKind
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
  if (entries.some((entry) => entry.name === ARTIFACT_INDEX && !entry.isDirectory)) {
    const relativePath = [ARTIFACT_ROOT, ...segments, ARTIFACT_INDEX].join('/')
    const indexPath = joinPath(source.rootPath, relativePath)
    const markdown = await readIndex(indexPath, source.connectionId)
    const parsed = parseArtifactIndex(markdown ?? '', folderName)
    if (!found.some((artifact) => artifact.indexPath === indexPath)) {
      found.push({
        id: `${source.worktreeId}:${relativePath}`,
        title: parsed.title,
        kind: parsed.kind,
        bot: parsed.bot,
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
