import React, { memo, useCallback, useMemo } from 'react'
import { Globe, Plus, X } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { useShallow } from '@/store/shallow'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { translate } from '@/i18n/i18n'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { appStoreActions } from '@/store/actions'
import type { BrowserWorkspace } from '../../../../../shared/browser/workspaces/browser-workspace-types'
import {
  dockedBrowserTabsOf,
  resolveActiveDockedBrowserTabId
} from '@/store/slices/browser/docking/right-sidebar-browser-dock'
import { registerBrowserOverlaySlotViewport } from '../../browser-pane/host-guest/viewport/browser-page-viewport'
import { useBrowserGuestPaintRetention } from '../../browser-pane/host-guest/retention/browser-guest-paint-retention'
import { useAnyBrowserPageMountAdmission } from '../../browser-pane/host-guest/retention/browser-page-mount-admission'
import { DeferredBrowserContent } from '../../browser-pane/assemble-chrome/DeferredBrowserContent'
import BrowserPane from '../../browser-pane/assemble-chrome/browser-workspace-pane'
import { BrowserFavicon } from '../../browser-pane/describe-page/browser-favicon'
import { getBrowserTabLabel } from '../../tab-bar/browser-tabs/browser-tab-label'

// NeXus: the right sidebar's Browser panel. Its tabs are BrowserWorkspaces marked `dock: 'right-sidebar'`.
// Why always mounted: Electron destroys a <webview> guest whose element leaves the document, so the panel
// hides in place (like RetainedPluginPanels) and pages survive switching sidebar tabs or workspaces.

const EMPTY_TABS: readonly BrowserWorkspace[] = []
const HIDDEN_PANEL_STYLE: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  opacity: 0,
  pointerEvents: 'none',
  zIndex: -1
}

/** Workspaces that hold sidebar tabs, in first-seen order so existing slots never move. */
function useDockedWorktreeIds(): string[] {
  return useAppStore(
    useShallow((s) =>
      Object.entries(s.browserTabsByWorktree)
        .filter(([, tabs]) => tabs.some((tab) => tab.dock === 'right-sidebar'))
        .map(([worktreeId]) => worktreeId)
    )
  )
}

export function openNewDockedBrowserTab(worktreeId: string): void {
  const state = useAppStore.getState()
  state.createBrowserTab(worktreeId, state.browserDefaultUrl ?? 'about:blank', {
    title: translate('auto.store.slices.browser.d175274b6d', 'New Browser Tab'),
    focusAddressBar: true,
    browserRuntimeEnvironmentId: null
  })
}

const DockedBrowserSlot = memo(function DockedBrowserSlot({
  browserTab,
  isActive,
  isWorktreeActive
}: {
  browserTab: BrowserWorkspace
  isActive: boolean
  isWorktreeActive: boolean
}): React.JSX.Element {
  const setSlotViewportRef = useCallback(
    (node: HTMLDivElement | null): void => {
      registerBrowserOverlaySlotViewport(browserTab.id, node)
    },
    [browserTab.id]
  )
  const pageIds = useMemo(
    () =>
      browserTab.pageIds && browserTab.pageIds.length > 0
        ? browserTab.pageIds
        : [browserTab.activePageId ?? browserTab.id],
    [browserTab.activePageId, browserTab.id, browserTab.pageIds]
  )
  const needsGuestPaint = useBrowserGuestPaintRetention(pageIds)
  const isMountAdmitted = useAnyBrowserPageMountAdmission(pageIds)
  const isPaintable = isActive || needsGuestPaint || isMountAdmitted
  return (
    <div
      className="absolute inset-0 flex min-h-0 flex-col overflow-clip bg-background"
      style={{
        display: isPaintable ? 'flex' : 'none',
        pointerEvents: isActive ? 'auto' : 'none',
        opacity: isActive ? 1 : 0
      }}
      aria-hidden={isActive ? undefined : true}
      data-docked-browser-tab-id={browserTab.id}
    >
      <div ref={setSlotViewportRef} className="absolute inset-0 flex min-h-0 flex-col" />
      <DeferredBrowserContent mountEligible={isPaintable} retainMounted={isWorktreeActive}>
        <BrowserPane
          browserTab={browserTab}
          isWorktreeActive={isWorktreeActive}
          isActive={isActive}
          chromeShortcutScope={isActive ? 'owned-target' : 'inactive'}
        />
      </DeferredBrowserContent>
    </div>
  )
})

const DockedWorktreeSlots = memo(function DockedWorktreeSlots({
  worktreeId,
  shown,
  isWorktreeActive
}: {
  worktreeId: string
  shown: boolean
  isWorktreeActive: boolean
}): React.JSX.Element {
  const { tabs, activeId } = useAppStore(
    useShallow((s) => ({
      tabs: dockedBrowserTabsOf(s.browserTabsByWorktree[worktreeId]) ?? EMPTY_TABS,
      activeId: resolveActiveDockedBrowserTabId(s, worktreeId)
    }))
  )
  return (
    <>
      {tabs.map((tab) => (
        <DockedBrowserSlot
          key={tab.id}
          browserTab={tab}
          isActive={shown && isWorktreeActive && tab.id === activeId}
          isWorktreeActive={isWorktreeActive}
        />
      ))}
    </>
  )
})

function DockedBrowserTabRow({ worktreeId }: { worktreeId: string }): React.JSX.Element {
  const t = useTranslate()
  const { tabs, activeId } = useAppStore(
    useShallow((s) => ({
      tabs: dockedBrowserTabsOf(s.browserTabsByWorktree[worktreeId]),
      activeId: resolveActiveDockedBrowserTabId(s, worktreeId)
    }))
  )
  const newTabLabel = t('browser.sidebarPanel.newTab', 'New tab')
  const closeLabel = t('browser.sidebarPanel.closeTab', 'Close tab')
  return (
    <div
      role="tablist"
      aria-label={t('browser.sidebarPanel.tab', 'Browser')}
      className="flex h-9 min-h-9 items-center gap-1 border-b border-sidebar-border px-1.5"
    >
      <div className="scrollbar-none flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const active = tab.id === activeId
          const label = getBrowserTabLabel(tab, t)
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              title={label}
              onClick={() => appStoreActions.selectDockedBrowserTab(worktreeId, tab.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  appStoreActions.selectDockedBrowserTab(worktreeId, tab.id)
                }
              }}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  appStoreActions.closeBrowserTab(tab.id)
                }
              }}
              className={cn(
                'group flex h-7 min-w-0 max-w-[180px] flex-1 basis-0 cursor-default items-center gap-1.5 rounded-md pl-2 pr-1 text-[12px] outline-none focus-visible:ring-1 focus-visible:ring-ring',
                active
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              )}
            >
              <BrowserFavicon
                faviconUrl={tab.faviconUrl}
                loading={tab.loading}
                className="size-3.5 shrink-0"
              />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <button
                type="button"
                aria-label={closeLabel}
                title={closeLabel}
                onClick={(event) => {
                  event.stopPropagation()
                  appStoreActions.closeBrowserTab(tab.id)
                }}
                className={cn(
                  'flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground',
                  active
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                )}
              >
                <X className="size-3" />
              </button>
            </div>
          )
        })}
      </div>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={newTabLabel}
              onClick={() => openNewDockedBrowserTab(worktreeId)}
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent/50 hover:text-foreground"
            >
              <Plus className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {newTabLabel}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  )
}

function DockedBrowserEmptyState({ worktreeId }: { worktreeId: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
      <Globe className="size-6 text-muted-foreground" />
      <p className="text-[12px] text-muted-foreground">
        {t('browser.sidebarPanel.empty', 'Open a page to browse beside the chat.')}
      </p>
      <button
        type="button"
        onClick={() => openNewDockedBrowserTab(worktreeId)}
        className="rounded-md bg-accent px-3 py-1.5 text-[12px] text-foreground hover:bg-accent/80"
      >
        {t('browser.sidebarPanel.openPage', 'Open a page')}
      </button>
    </div>
  )
}

/** Mounted beside the sidebar's panels whether or not Browser is shown; `shown` only hides it in place. */
const RetainedDockedBrowserPanel = memo(function RetainedDockedBrowserPanel({
  shown
}: {
  shown: boolean
}): React.JSX.Element | null {
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const dockedWorktreeIds = useDockedWorktreeIds()
  const activeHasTabs = useAppStore((s) =>
    activeWorktreeId
      ? dockedBrowserTabsOf(s.browserTabsByWorktree[activeWorktreeId]).length > 0
      : false
  )
  if (dockedWorktreeIds.length === 0 && !shown) {
    return null
  }
  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      // Hidden pages stay laid out (not display:none) so agents can still screenshot and drive them.
      style={shown ? undefined : HIDDEN_PANEL_STYLE}
      inert={!shown}
      data-right-sidebar-panel={shown ? '' : undefined}
      data-docked-browser-panel=""
    >
      {shown && activeWorktreeId && activeHasTabs ? (
        <DockedBrowserTabRow worktreeId={activeWorktreeId} />
      ) : null}
      <div className="relative min-h-0 flex-1">
        {dockedWorktreeIds.map((worktreeId) => (
          <DockedWorktreeSlots
            key={worktreeId}
            worktreeId={worktreeId}
            shown={shown}
            isWorktreeActive={worktreeId === activeWorktreeId}
          />
        ))}
        {shown && activeWorktreeId && !activeHasTabs ? (
          <DockedBrowserEmptyState worktreeId={activeWorktreeId} />
        ) : null}
      </div>
    </div>
  )
})

export default RetainedDockedBrowserPanel
