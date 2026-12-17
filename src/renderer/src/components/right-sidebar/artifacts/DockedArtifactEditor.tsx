import { Suspense } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { RecoverableRenderErrorBoundary } from '../../error-boundaries/RecoverableRenderErrorBoundary'

const EditorPanel = lazy(() => import('../../editor/EditorPanel'))

/** The opened artifact in place of the list; its header holds the way back. */
export function DockedArtifactEditor({ fileId }: { fileId: string }): React.JSX.Element {
  return (
    <div className="flex min-h-0 flex-1 bg-editor-surface" data-docked-artifact="">
      <RecoverableRenderErrorBoundary
        key={fileId}
        boundaryId="right-sidebar-artifact"
        surface="right-sidebar"
      >
        <Suspense fallback={null}>
          <EditorPanel activeFileId={fileId} activeViewStateId={fileId} isCmdSaveOwner={false} />
        </Suspense>
      </RecoverableRenderErrorBoundary>
    </div>
  )
}
