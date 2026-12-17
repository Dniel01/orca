// NeXus artifacts, Traycer style: every artifact is a folder with an `index.md` (and an `index.html`
// for a mockup); an artifact inside another's folder is its child. These actions only create
// folders and move them, never delete.
import { basename, dirname, joinPath } from '@/lib/path'
import { useAppStore } from '@/store/index'
import type { OpenFileOptions } from '@/store/slices/editor/types/editor-files-slice'
import {
  ARTIFACT_INDEX,
  ARTIFACT_ROOT,
  artifactIndexMarkdown,
  type ArtifactKind
} from './artifact-index'
import type { ArtifactRecord } from './load-workspace-artifacts'

/** A folder name from a title: lowercase letters, digits and dashes. */
export function artifactSlug(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return slug || 'artefacto'
}

/** Whether `folder` sits inside `ancestor` (or is it): an artifact never moves into itself. */
export function isInsideFolder(folder: string, ancestor: string): boolean {
  const a = ancestor.replace(/[\\/]+$/, '')
  const f = folder.replace(/[\\/]+$/, '')
  return f === a || f.startsWith(`${a}/`) || f.startsWith(`${a}\\`)
}

function scope(connectionId?: string): { connectionId?: string } {
  return connectionId ? { connectionId } : {}
}

async function freeFolder(parent: string, slug: string, connectionId?: string): Promise<string> {
  for (let n = 1; n < 200; n += 1) {
    const folder = joinPath(parent, n === 1 ? slug : `${slug}-${n}`)
    if (!(await window.api.fs.pathExists({ filePath: folder, ...scope(connectionId) }))) {
      return folder
    }
  }
  throw new Error('no free name')
}

/** Beside the open chat, even when the artifact belongs to another of the bot's projects. */
function dockHere(): OpenFileOptions {
  const { activeWorktreeId } = useAppStore.getState()
  return { dock: true, ...(activeWorktreeId ? { placementWorkspaceId: activeWorktreeId } : {}) }
}

export async function createArtifact(input: {
  rootPath: string
  worktreeId: string
  connectionId?: string
  parent: ArtifactRecord | null
  title: string
  kind: ArtifactKind
}): Promise<string> {
  const parentFolder = input.parent?.folderPath ?? joinPath(input.rootPath, ARTIFACT_ROOT)
  await window.api.fs
    .createDir({ dirPath: parentFolder, ...scope(input.connectionId) })
    .catch(() => undefined)
  const folder = await freeFolder(parentFolder, artifactSlug(input.title), input.connectionId)
  await window.api.fs.createDir({ dirPath: folder, ...scope(input.connectionId) })
  const indexPath = joinPath(folder, ARTIFACT_INDEX)
  await window.api.fs.writeFile({
    filePath: indexPath,
    content: artifactIndexMarkdown({ title: input.title, kind: input.kind }),
    ...scope(input.connectionId)
  })
  const relativePath = indexPath.slice(input.rootPath.length).replace(/^[\\/]+/, '')
  useAppStore.getState().openFile(
    {
      filePath: indexPath,
      relativePath,
      worktreeId: input.worktreeId,
      language: 'markdown',
      mode: 'edit'
    },
    dockHere()
  )
  return folder
}

/** Moves an artifact (with its children) under another, or back to the top when `target` is null. */
export async function moveArtifact(
  artifact: ArtifactRecord,
  target: ArtifactRecord | null,
  rootPath: string
): Promise<boolean> {
  const destinationParent = target?.folderPath ?? joinPath(rootPath, ARTIFACT_ROOT)
  if (
    (target && isInsideFolder(target.folderPath, artifact.folderPath)) ||
    dirname(artifact.folderPath) === destinationParent
  ) {
    return false
  }
  const destination = await freeFolder(
    destinationParent,
    basename(artifact.folderPath),
    artifact.connectionId
  )
  await window.api.fs.rename({
    oldPath: artifact.folderPath,
    newPath: destination,
    ...scope(artifact.connectionId)
  })
  return true
}

export function openArtifact(artifact: ArtifactRecord): void {
  const filePath = artifact.pagePath ?? artifact.indexPath
  const relativePath = artifact.pagePath
    ? artifact.relativePath.replace(/index\.md$/, 'index.html')
    : artifact.relativePath
  useAppStore.getState().openFile(
    {
      filePath,
      relativePath,
      worktreeId: artifact.worktreeId,
      language: artifact.pagePath ? 'html' : 'markdown',
      mode: 'edit'
    },
    dockHere()
  )
}
