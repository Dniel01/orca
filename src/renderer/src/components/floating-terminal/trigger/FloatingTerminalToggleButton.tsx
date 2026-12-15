import { useTranslation } from 'react-i18next'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { FloatingTerminalIconContextMenu } from './FloatingTerminalIconContextMenu'
import {
  useFloatingWorkspaceShortcutLabel,
  withShortcutHint
} from '@/lib/keyboard/with-shortcut-hint'
import { useAppStore } from '@/store/index'
import { selectFloatingWorkspaceHasUnread } from '@/store/workspaces/floating/floating-workspace-unread-selector'
import {
  anchorFloatingTerminalTriggerPosition,
  clampFloatingTerminalTriggerPosition,
  getDefaultFloatingTerminalTriggerCommittedPosition,
  getDefaultFloatingTerminalTriggerPosition,
  keepFloatingTerminalTriggerClear,
  persistFloatingTerminalTriggerPosition,
  readPersistedFloatingTerminalTriggerPosition,
  resolveFloatingTerminalTriggerCommittedPosition,
  resolveFloatingTerminalTriggerPosition,
  shouldReconcileFloatingTerminalTriggerPosition,
  type FloatingTerminalTriggerCommittedPosition,
  type FloatingTerminalTriggerPosition,
  type FloatingTerminalTriggerPositionSource
} from './floating-terminal-trigger-position'
import { useFloatingTerminalTriggerKeepClearRects } from './floating-terminal-trigger-keep-clear'
import { useTranslate } from '@/i18n/use-translate'

const FLOATING_TERMINAL_TRIGGER_DRAG_THRESHOLD = 4

type FloatingTerminalTriggerPositionState = {
  committedPosition: FloatingTerminalTriggerCommittedPosition
  position: FloatingTerminalTriggerPosition
  source: FloatingTerminalTriggerPositionSource
}

function readInitialTriggerPosition(): FloatingTerminalTriggerPositionState {
  const defaultCommittedPosition = getDefaultFloatingTerminalTriggerCommittedPosition()
  const defaultPosition = getDefaultFloatingTerminalTriggerPosition()
  if (typeof window === 'undefined') {
    return {
      committedPosition: defaultCommittedPosition,
      position: defaultPosition,
      source: 'default'
    }
  }
  const persistedPosition = readPersistedFloatingTerminalTriggerPosition()
  return persistedPosition
    ? {
        committedPosition: persistedPosition,
        position: shouldReconcileFloatingTerminalTriggerPosition('user')
          ? resolveFloatingTerminalTriggerPosition(persistedPosition, 'user')
          : resolveFloatingTerminalTriggerCommittedPosition(persistedPosition),
        source: 'user'
      }
    : {
        committedPosition: defaultCommittedPosition,
        position: defaultPosition,
        source: 'default'
      }
}

export function FloatingTerminalToggleButton({
  open,
  onToggle
}: {
  open: boolean
  onToggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  // Memoized: subscribe so a language change still repaints its labels.
  useTranslation()
  const shortcutLabel = useFloatingWorkspaceShortcutLabel('floatingTerminal.toggle')
  // Read shared unread state so engaging with or closing a tab clears its minimized-panel attention dot.
  const hasFloatingUnread = useAppStore(selectFloatingWorkspaceHasUnread)
  const showAttentionDot = !open && hasFloatingUnread
  const initialPositionState = useRef<FloatingTerminalTriggerPositionState | null>(null)
  if (initialPositionState.current === null) {
    initialPositionState.current = readInitialTriggerPosition()
  }
  const positionSourceRef = useRef<FloatingTerminalTriggerPositionSource>(
    initialPositionState.current.source
  )
  const committedPositionRef = useRef<FloatingTerminalTriggerCommittedPosition>(
    initialPositionState.current.committedPosition
  )
  const [position, setPosition] = useState(initialPositionState.current.position)
  const keepClear = useFloatingTerminalTriggerKeepClearRects()
  const [dragging, setDragging] = useState(false)
  // A drag follows the pointer; once dropped, the button shows, and saves, clear of the comment box.
  const shown = dragging ? position : keepFloatingTerminalTriggerClear(position, keepClear)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    left: number
    top: number
    moved: boolean
  } | null>(null)
  const stagedPositionRef = useRef<FloatingTerminalTriggerPosition | null>(null)
  const suppressClickRef = useRef(false)

  const previewPosition = useCallback((nextPosition: FloatingTerminalTriggerPosition): void => {
    const clamped = clampFloatingTerminalTriggerPosition(nextPosition)
    stagedPositionRef.current = clamped
    setPosition(clamped)
  }, [])

  const commitPosition = useCallback((nextPosition: FloatingTerminalTriggerPosition): void => {
    stagedPositionRef.current = null
    const clamped = clampFloatingTerminalTriggerPosition(nextPosition)
    setPosition(clamped)
    const anchoredPosition = anchorFloatingTerminalTriggerPosition(clamped)
    if (!anchoredPosition) {
      return
    }
    committedPositionRef.current = anchoredPosition
    positionSourceRef.current = 'user'
    persistFloatingTerminalTriggerPosition(anchoredPosition)
  }, [])

  const reconcilePosition = useCallback((): void => {
    setPosition((current) => {
      if (!shouldReconcileFloatingTerminalTriggerPosition(positionSourceRef.current)) {
        // Wait for final viewport sizing before clamping away the user’s saved drag position.
        return current
      }
      const next = resolveFloatingTerminalTriggerPosition(
        committedPositionRef.current,
        positionSourceRef.current
      )
      return next
    })
  }, [])

  useLayoutEffect(() => {
    // Re-anchor defaults before paint because Electron’s initial viewport can precede final window sizing.
    reconcilePosition()
  }, [reconcilePosition])

  useEffect(() => {
    const handleResize = (): void => reconcilePosition()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [reconcilePosition])

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>): void => {
    if (event.button !== 0) {
      return
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: shown.left,
      top: shown.top,
      moved: false
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.hypot(dx, dy) < FLOATING_TERMINAL_TRIGGER_DRAG_THRESHOLD) {
      return
    }
    if (!drag.moved) {
      drag.moved = true
      setDragging(true)
    }
    previewPosition({
      left: drag.left + dx,
      top: drag.top + dy
    })
  }

  const handlePointerEnd = (event: React.PointerEvent<HTMLButtonElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }
    suppressClickRef.current = drag.moved
    if (drag.moved && stagedPositionRef.current) {
      commitPosition(keepFloatingTerminalTriggerClear(stagedPositionRef.current, keepClear))
    }
    dragRef.current = null
    setDragging(false)
  }

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>): void => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      event.preventDefault()
      event.stopPropagation()
      return
    }
    onToggle()
  }

  return (
    <FloatingTerminalIconContextMenu
      currentLocation="floating-button"
      // Keep the toggle above the panel so overlapping areas remain clickable.
      className="fixed z-[46]"
      style={{ left: shown.left, top: shown.top }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            // NeXus: a labeled pill ("Terminal") so it reads at a glance. Solid colors, no shadow or blur.
            className="relative h-9 w-[112px] cursor-grab gap-1.5 rounded-lg border border-[#2A313C] bg-[#161A21] px-3 text-[13px] font-semibold text-[#E6EDF3] hover:-translate-y-0.5 hover:bg-[#1F2630] hover:text-[#E6EDF3] active:translate-y-0 active:cursor-grabbing aria-pressed:border-[#8AB4FF]"
            data-floating-terminal-toggle
            aria-label={
              open
                ? t(
                    'auto.components.floating.terminal.FloatingTerminalToggleButton.5785dd9148',
                    'Minimize floating workspace'
                  )
                : showAttentionDot
                  ? t(
                      'auto.components.floating.terminal.FloatingTerminalToggleButton.4cb418b991',
                      'Show floating workspace, new activity'
                    )
                  : t(
                      'auto.components.floating.terminal.FloatingTerminalToggleButton.3b04b065b5',
                      'Show floating workspace'
                    )
            }
            aria-pressed={open}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onClick={handleClick}
          >
            <SquareTerminal className="size-4 text-[#8AB4FF]" />
            <span>Terminal</span>
            {showAttentionDot ? (
              // Match unread attention color; match the ring to the button fill so the dot stays legible in both themes.
              <span
                aria-hidden
                data-floating-terminal-attention
                className="pointer-events-none absolute right-1 top-1 size-2 rounded-full bg-amber-500 ring-2 ring-[#161A21]"
              />
            ) : null}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="left" sideOffset={6}>
          {withShortcutHint(
            open
              ? t(
                  'auto.components.floating.terminal.FloatingTerminalToggleButton.5785dd9148',
                  'Minimize floating workspace'
                )
              : t(
                  'auto.components.floating.terminal.FloatingTerminalToggleButton.3b04b065b5',
                  'Show floating workspace'
                ),
            shortcutLabel
          )}
        </TooltipContent>
      </Tooltip>
    </FloatingTerminalIconContextMenu>
  )
}
