import { ChevronUp, SquareTerminal } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useAppStore } from '@/store/index'
import { appStoreActions } from '@/store/actions'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { TOGGLE_FLOATING_TERMINAL_EVENT } from '../workspace/floating-workspace-open-intent'
import { FloatingTerminalIconContextMenu } from '../trigger/FloatingTerminalIconContextMenu'
import { clampDockBottomHeight } from './terminal-dock-bounds'
import { getTerminalDockSlot } from './terminal-dock-slot'
import { setTerminalDockState } from './terminal-dock-state'

const EMPTY_TABS: Tab[] = []
const PULL_THRESHOLD = 8

function toggleTerminal(): void {
  window.dispatchEvent(new CustomEvent(TOGGLE_FLOATING_TERMINAL_EVENT))
}

function tabLabel(tab: Tab): string {
  return tab.customLabel || tab.label || 'Terminal'
}

/** Hides whole tab chips that do not fit, so nothing is ever cut in half or pushed under the title. */
function useFitChildren(box: React.RefObject<HTMLDivElement | null>, deps: unknown[]): void {
  useLayoutEffect(() => {
    const node = box.current
    if (!node) {
      return
    }
    const fit = (): void => {
      const children = [...node.children] as HTMLElement[]
      for (const child of children) {
        child.style.display = ''
      }
      const right = node.getBoundingClientRect().right
      for (const child of children) {
        if (child.getBoundingClientRect().right > right + 0.5) {
          child.style.display = 'none'
        }
      }
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    return () => observer.disconnect()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- refit when the tab list changes.
  }, deps)
}

/**
 * NeXus: the terminal's own bar, under the page and right of the projects list. The whole bar opens and
 * closes the terminal; while it is closed you can pick a tab straight from here or drag the bar up to pull
 * the terminal out at the height you want. Right-click moves the launcher to the corner pill.
 */
export function NexusTerminalBar({
  open,
  shortcut
}: {
  open: boolean
  shortcut: string | null | undefined
}): React.JSX.Element {
  const tabs = useAppStore(
    (state) => state.unifiedTabsByWorktree[FLOATING_TERMINAL_WORKTREE_ID] ?? EMPTY_TABS
  )
  const ordered = [...tabs].sort((a, b) => a.sortOrder - b.sortOrder)
  const tabsRef = useRef<HTMLDivElement | null>(null)
  const pullRef = useRef<{ pointerId: number; startY: number; pulled: boolean } | null>(null)
  const suppressClickRef = useRef(false)
  useFitChildren(tabsRef, [ordered.length, open, ordered.map(tabLabel).join('|')])

  return (
    <FloatingTerminalIconContextMenu currentLocation="status-bar" className="block shrink-0">
      <div
        role="button"
        tabIndex={0}
        aria-pressed={open}
        aria-label={open ? 'Cerrar la terminal' : 'Abrir la terminal'}
        title="Pulsa la barra para abrir o cerrar la terminal, o arrástrala hacia arriba"
        data-nexus-terminal-bar=""
        className={[
          'relative grid h-9 cursor-pointer select-none grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-t border-border px-3.5',
          open ? 'bg-accent' : 'bg-card hover:bg-accent/60'
        ].join(' ')}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false
            return
          }
          toggleTerminal()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            toggleTerminal()
          }
        }}
        onPointerDown={(event) => {
          if (open || event.button !== 0) {
            return
          }
          pullRef.current = { pointerId: event.pointerId, startY: event.clientY, pulled: false }
        }}
        onPointerMove={(event) => {
          const pull = pullRef.current
          if (!pull || pull.pointerId !== event.pointerId) {
            return
          }
          const up = pull.startY - event.clientY
          if (!pull.pulled && up < PULL_THRESHOLD) {
            return
          }
          if (!pull.pulled) {
            pull.pulled = true
            event.currentTarget.setPointerCapture(event.pointerId)
            setTerminalDockState({ dock: 'bottom' })
            toggleTerminal()
          }
          const slot = getTerminalDockSlot()
          const barTop = slot ? slot.top + slot.height : pull.startY
          const viewport = { width: window.innerWidth, height: window.innerHeight }
          setTerminalDockState({
            bottomHeight: clampDockBottomHeight(barTop - event.clientY, viewport)
          })
        }}
        onPointerUp={(event) => {
          if (pullRef.current?.pointerId === event.pointerId) {
            suppressClickRef.current = pullRef.current.pulled
            pullRef.current = null
          }
        }}
        onPointerCancel={() => {
          pullRef.current = null
        }}
      >
        {/* A thin blue line on top says the terminal is open (or that the bar can open it, on hover). */}
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 -top-px h-0.5 ${open ? 'bg-[#3B82F6] dark:bg-[#8AB4FF]' : 'bg-transparent'}`}
        />
        <div
          ref={tabsRef}
          className="col-start-1 row-start-1 flex min-w-0 items-center gap-1 overflow-hidden"
        >
          {open
            ? null
            : ordered.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  title={`Abrir ${tabLabel(tab)}`}
                  className="flex h-[22px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  onClick={(event) => {
                    event.stopPropagation()
                    appStoreActions.activateTab(tab.id, {
                      worktreeId: FLOATING_TERMINAL_WORKTREE_ID
                    })
                    toggleTerminal()
                  }}
                >
                  <span aria-hidden className="size-1.5 rounded-full bg-muted-foreground" />
                  <span className="max-w-[160px] truncate">{tabLabel(tab)}</span>
                </button>
              ))}
        </div>
        <span className="col-start-2 row-start-1 flex items-center gap-2 text-[14.5px] font-semibold tracking-[0.01em] text-foreground">
          <SquareTerminal className="size-[17px] text-[#3B82F6] dark:text-[#8AB4FF]" />
          Terminal
          <ChevronUp
            className={`size-3.5 text-muted-foreground transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        </span>
        <span className="col-start-3 row-start-1 justify-self-end truncate font-mono text-[11px] text-muted-foreground">
          {shortcut ?? ''}
        </span>
      </div>
    </FloatingTerminalIconContextMenu>
  )
}
