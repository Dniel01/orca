import type { OpenFile } from '../types/open-file'

/** A sidebar artifact has no tab to restore; only its unsaved text is worth keeping. */
export function isSavedWithSession(file: Pick<OpenFile, 'dock' | 'isDirty'>): boolean {
  return file.dock !== 'right-sidebar' || file.isDirty
}
