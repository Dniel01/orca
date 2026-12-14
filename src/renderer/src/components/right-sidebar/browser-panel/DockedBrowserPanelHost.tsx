import { Suspense } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useAppStore } from '@/store/index'
import { RecoverableRenderErrorBoundary } from '../../error-boundaries/RecoverableRenderErrorBoundary'

// NeXus: the Browser panel loads with the browser code, the first time it is shown or holds a tab.
const LazyRetainedDockedBrowserPanel = lazy(() => import('./RetainedDockedBrowserPanel'))

export function DockedBrowserPanelHost({ shown }: { shown: boolean }): React.JSX.Element | null {
  const hasDockedBrowserTabs = useAppStore((s) =>
    Object.values(s.browserTabsByWorktree).some((tabs) =>
      tabs.some((tab) => tab.dock === 'right-sidebar')
    )
  )
  if (!shown && !hasDockedBrowserTabs) {
    return null
  }
  return (
    // Own boundary: a browser failure must not take down the whole sidebar and its buttons.
    <RecoverableRenderErrorBoundary boundaryId="right-sidebar-browser" surface="right-sidebar">
      <Suspense fallback={null}>
        <LazyRetainedDockedBrowserPanel shown={shown} />
      </Suspense>
    </RecoverableRenderErrorBoundary>
  )
}
