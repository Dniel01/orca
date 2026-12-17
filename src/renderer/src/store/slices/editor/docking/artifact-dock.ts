// NeXus: canvases and artifacts open in the right sidebar's Artifacts panel, so the chat stays beside them.
// A docked artifact is a normal OpenFile with `dock: 'right-sidebar'` and no center tab.
import { isLienzoPath } from '@/components/editor/lienzo/lienzo-document'
import { isFloatingWorkspaceId } from '../../../../../../shared/workspace/identity/floating-workspace-worktree'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../../../shared/workspace-layout/layout-owner-switch'
import type { AppState } from '../../../types'
import { applyOpenFileToState, type OpenFileApplyScratch } from '../opening/open-file-apply'
import { editorPlacementIndex } from '../tabs/workspace-editor-files'
import type { OpenFileOptions } from '../types/editor-files-slice'
import type { EditorGet, EditorSet } from '../types/editor-set-get'
import type { OpenFile } from '../types/open-file'

/** A canvas needs room beside the chat; a narrower sidebar grows to this, a wider one is left alone. */
const MIN_DOCKED_ARTIFACT_WIDTH = 520
/** The least its toolbar fits in. */
const TIGHT_DOCKED_ARTIFACT_WIDTH = 400
const MIN_CHAT_WIDTH = 360
/** The app rail, which stays when the left sidebar folds. */
const APP_RAIL_WIDTH = 40

/** Room for the canvas and the chat both: a window too narrow for that folds the left sidebar first. */
function roomForDockedArtifact(
  state: Pick<AppState, 'sidebarOpen' | 'sidebarWidth' | 'rightSidebarWidth'>,
  windowWidth: number
): Pick<AppState, 'sidebarOpen' | 'rightSidebarWidth'> {
  const wanted = Math.max(state.rightSidebarWidth, MIN_DOCKED_ARTIFACT_WIDTH)
  const beside = windowWidth - APP_RAIL_WIDTH - MIN_CHAT_WIDTH
  const sidebarOpen =
    state.sidebarOpen && beside - state.sidebarWidth >= TIGHT_DOCKED_ARTIFACT_WIDTH
  const room = beside - (sidebarOpen ? state.sidebarWidth : 0)
  return {
    sidebarOpen,
    rightSidebarWidth: Math.min(wanted, Math.max(room, TIGHT_DOCKED_ARTIFACT_WIDTH))
  }
}

export type ArtifactDockSlice = {
  /** The artifact the Artifacts panel shows instead of its list, per workspace. */
  dockedArtifactByWorkspace: Record<string, string>
  closeDockedArtifact: (workspaceId: string) => void
}

/** Whether an open lands in the sidebar: every canvas, and any other artifact opened from a link or the panel. */
export function shouldDockArtifact(
  file: Pick<OpenFile, 'filePath' | 'mode'>,
  workspaceId: string,
  opener: { dock?: boolean; link: boolean }
): boolean {
  return (
    !ORCA_LAYOUT_OWNER_IS_MAIN &&
    file.mode === 'edit' &&
    !isFloatingWorkspaceId(workspaceId) &&
    (opener.dock ??
      (isLienzoPath(file.filePath) ||
        (opener.link && file.filePath.replace(/\\/g, '/').includes('/.artefactos/'))))
  )
}

export function dockedArtifactOf(
  state: Pick<AppState, 'dockedArtifactByWorkspace' | 'openFiles'>,
  workspaceId: string | null
): OpenFile | null {
  const fileId = workspaceId ? state.dockedArtifactByWorkspace[workspaceId] : undefined
  return fileId ? (state.openFiles.find((file) => file.id === fileId) ?? null) : null
}

function hasCenterTab(state: AppState, fileId: string): boolean {
  return editorPlacementIndex(state.unifiedTabsByWorktree).workspacesByEntityId.has(fileId)
}

/** Drops a closed artifact's record. One with unsaved edits stays until autosave has written them. */
function withoutDockedRecord(state: AppState, fileId: string | undefined): Partial<AppState> {
  const file = state.openFiles.find((entry) => entry.id === fileId)
  if (
    !file ||
    file.dock !== 'right-sidebar' ||
    file.isDirty ||
    file.id in state.editorDrafts ||
    hasCenterTab(state, file.id)
  ) {
    return {}
  }
  return { openFiles: state.openFiles.filter((entry) => entry.id !== file.id) }
}

/** Opens the file in the sidebar; null when it has to stay in the center. */
export function openDockedArtifact(
  set: EditorSet,
  get: EditorGet,
  file: Omit<OpenFile, 'id' | 'isDirty'>,
  options: OpenFileOptions | undefined
): string | null {
  const workspaceId = options?.placementWorkspaceId ?? file.worktreeId
  const open = get().openFiles.find(
    (entry) =>
      entry.mode === 'edit' &&
      entry.filePath === file.filePath &&
      entry.worktreeId === file.worktreeId &&
      hasCenterTab(get(), entry.id)
  )
  if (open) {
    // An older center tab moves over, unless it holds unsaved edits or is all its workspace shows.
    const tabs = get().unifiedTabsByWorktree[workspaceId] ?? []
    if (open.isDirty || open.id in get().editorDrafts || tabs.length < 2) {
      return null
    }
    get().closeFile(open.id)
    if (hasCenterTab(get(), open.id)) {
      return null
    }
  }
  const scratch: OpenFileApplyScratch = {
    editorItemFileId: file.filePath,
    editorItemTargetGroupId: undefined,
    editorItemIsPreview: false,
    refused: false
  }
  set((state) => {
    const { openFiles = state.openFiles } = applyOpenFileToState(
      state,
      file,
      { ...options, preview: false, selection: 'none' },
      scratch
    )
    const fileId = scratch.editorItemFileId
    const previous = state.dockedArtifactByWorkspace[workspaceId]
    const docked = openFiles.map((entry) =>
      entry.id === fileId ? { ...entry, dock: 'right-sidebar' as const } : entry
    )
    const reveal =
      (options?.selection ?? 'focus') === 'focus' && state.activeWorktreeId === workspaceId
    return {
      openFiles: docked,
      ...(previous === fileId
        ? {}
        : withoutDockedRecord({ ...state, openFiles: docked }, previous)),
      dockedArtifactByWorkspace: { ...state.dockedArtifactByWorkspace, [workspaceId]: fileId },
      ...(reveal
        ? {
            rightSidebarOpen: true,
            rightSidebarTab: 'artifacts' as const,
            ...roomForDockedArtifact(state, window.innerWidth),
            rightSidebarRouteRequestId: state.rightSidebarRouteRequestId + 1,
            rightSidebarRouteFocusesVaultSearch: false
          }
        : {})
    }
  })
  return scratch.editorItemFileId
}

export function createArtifactDockSlice(set: EditorSet): ArtifactDockSlice {
  return {
    dockedArtifactByWorkspace: {},
    closeDockedArtifact: (workspaceId) =>
      set((state) => {
        const { [workspaceId]: fileId, ...rest } = state.dockedArtifactByWorkspace
        return { ...withoutDockedRecord(state, fileId), dockedArtifactByWorkspace: rest }
      })
  }
}

/** A sidebar artifact has no tab to restore; only its unsaved text is worth keeping. */
export function isSavedWithSession(file: Pick<OpenFile, 'dock' | 'isDirty'>): boolean {
  return file.dock !== 'right-sidebar' || file.isDirty
}
