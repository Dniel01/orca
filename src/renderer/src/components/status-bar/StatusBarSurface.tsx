import React from 'react'
import { useTranslation } from 'react-i18next'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { shouldOpenStatusBarContextMenu } from './composition/status-bar-context-menu-policy'
import { CaffeinateStatusSegment } from './CaffeinateStatusSegment'
import { PluginStatusBarItems } from './plugins/PluginStatusBarItems'
import { StatusBarAttentionPill } from './attention/StatusBarAttentionPill'
import { WorkspaceCleanupStatusChip } from '../workspace-cleanup/removal/run/WorkspaceCleanupStatusChip'
import { CLOSE_ALL_CONTEXT_MENUS_EVENT } from '@/lib/overlay-interaction/close-all-context-menus'
import { useStatusBarController } from './composition/use-status-bar-controller'
import { StatusBarUsageArea } from './StatusBarUsageArea'
import { attachSidewaysWheel } from '../tab-bar/strip/tab-strip-scroll-metrics'
import { StatusBarVisibilityMenu } from './composition/StatusBarVisibilityMenu'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { GitBlameStatusSegment } from './GitBlameStatusSegment'
import { TerminalBarButton } from '@/components/floating-terminal/dock/TerminalBarButton'
import { FloatingTerminalIconContextMenu } from '@/components/floating-terminal/trigger/FloatingTerminalIconContextMenu'

const PetStatusSegment = lazyWithRetry(() =>
  import('./PetStatusSegment').then((module) => ({ default: module.PetStatusSegment }))
)
const ResourceUsageStatusSegment = lazyWithRetry(() =>
  import('./resources/ResourceUsageStatusSegment').then((module) => ({
    default: module.ResourceUsageStatusSegment
  }))
)
const PortsStatusSegment = lazyWithRetry(() =>
  import('./host-connections/PortsStatusSegment').then((module) => ({
    default: module.PortsStatusSegment
  }))
)
const SshStatusSegment = lazyWithRetry(() =>
  import('./host-connections/SshStatusSegment').then((module) => ({
    default: module.SshStatusSegment
  }))
)

export type StatusBarProps = {
  floatingTerminalOpen: boolean
}

export function StatusBarSurface({
  floatingTerminalOpen
}: StatusBarProps): React.JSX.Element | null {
  // Memoized labels still need to follow language changes.
  useTranslation()
  const controller = useStatusBarController(floatingTerminalOpen)
  if (!controller) {
    return null
  }
  const {
    floatingTerminalShortcut,
    petEnabled,
    setMenuOpen,
    setMenuPoint,
    showFloatingTerminalToggle,
    showFloatingWorkspaceAttentionDot,
    showGitBlame,
    showPorts,
    showResourceUsage,
    showSsh
  } = controller
  return (
    <div
      data-orca-status-bar=""
      // Why: one line at any width. overflow-clip (not hidden) so focus can't scroll the bar; the clip margin spares focus rings and badge dots.
      // bg-shell-frame: the bar continues the shell frame below the pane card, with or without the rail (AppWorkspaceShell).
      className="flex items-center h-6 min-h-[24px] px-3.5 gap-4 overflow-clip [overflow-clip-margin:3px] whitespace-nowrap bg-shell-frame text-xs select-none shrink-0 relative"
      onContextMenuCapture={(event) => {
        if (!shouldOpenStatusBarContextMenu(event.target)) {
          return
        }
        // Close peer menus and anchor at the cursor so repeated right-clicks reposition the menu.
        event.preventDefault()
        window.dispatchEvent(new Event(CLOSE_ALL_CONTEXT_MENUS_EVENT))
        const bounds = event.currentTarget.getBoundingClientRect()
        setMenuPoint({ x: event.clientX - bounds.left, y: event.clientY - bounds.top })
        setMenuOpen(true)
      }}
    >
      {showFloatingTerminalToggle ? (
        <FloatingTerminalIconContextMenu currentLocation="status-bar" className="relative flex">
          <TerminalBarButton
            open={floatingTerminalOpen}
            shortcut={floatingTerminalShortcut}
            hasNewActivity={showFloatingWorkspaceAttentionDot}
          />
        </FloatingTerminalIconContextMenu>
      ) : null}
      {!isPairedWebClientWindow() ? <PluginStatusBarItems alignment="left" /> : null}
      <StatusBarUsageArea controller={controller} />

      {/* Why: attention segments shrink only after usage reaches its minimum, then scroll instead of
          compressing; the row's padding keeps edge badges and focus rings inside the scroll box. */}
      <div
        ref={attachSidewaysWheel}
        className="-mx-1 flex min-w-0 items-center self-stretch overflow-x-auto scrollbar-none"
      >
        <div className="flex w-max items-center gap-3 px-1">
          {!isPairedWebClientWindow() ? (
            <>
              <PluginStatusBarItems alignment="right" />
              <CaffeinateStatusSegment />
            </>
          ) : null}
          {showGitBlame ? <GitBlameStatusSegment /> : null}
          <React.Suspense fallback={null}>
            {petEnabled ? <PetStatusSegment /> : null}
            {showResourceUsage ? <ResourceUsageStatusSegment /> : null}
            {showPorts ? <PortsStatusSegment /> : null}
            {showSsh ? <SshStatusSegment /> : null}
          </React.Suspense>
        </div>
      </div>

      {/* Why outside the scrolling strip: cleanup progress, resume and updates must stay in view at any width. */}
      <WorkspaceCleanupStatusChip />
      <StatusBarAttentionPill />

      <StatusBarVisibilityMenu controller={controller} />
    </div>
  )
}
