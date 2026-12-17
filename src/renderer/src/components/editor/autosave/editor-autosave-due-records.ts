import type { AppState } from '@/store/types'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import { editorBufferIdOfView } from '@/store/slices/editor/buffers/editor-buffer-views'
import { canAutoSaveOpenFile, isAutosaveSuspendedForFile } from './editor-autosave'

export type EditorAutoSaveDue = { file: OpenFile; draft: string }

/** Choose the first autosave-capable view per record; read-only/preview siblings must not cancel that record’s timer. */
export function editorAutoSaveDueRecords(
  state: AppState,
  isHeld: (state: AppState, file: OpenFile) => boolean
): Map<string, EditorAutoSaveDue> {
  const due = new Map<string, EditorAutoSaveDue>()
  const autoSaveAll = state.settings?.editorAutoSave === true
  const decided = new Set<string>()
  for (const file of state.openFiles) {
    const key = editorBufferIdOfView(state, file.id)
    // A sidebar artifact has no tab to show a dirty mark or ask on close, so it always saves itself.
    if (!autoSaveAll && file.dock !== 'right-sidebar') {
      continue
    }
    if (decided.has(key) || !canAutoSaveOpenFile(file)) {
      continue
    }
    decided.add(key)
    const draft = state.editorDrafts[file.id]
    if (
      file.isDirty &&
      draft !== undefined &&
      // Why: suspension holds until the user picks a side via the banner (or saves manually).
      !isAutosaveSuspendedForFile(file) &&
      !isHeld(state, file)
    ) {
      due.set(key, { file, draft })
    }
  }
  return due
}
