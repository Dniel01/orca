import { useLayoutEffect, useRef, useState } from 'react'
import { clampDockBottomHeight } from './terminal-dock-bounds'
import { setTerminalDockSlot } from './terminal-dock-slot'
import { useTerminalDockState } from './terminal-dock-state'

function useViewportHeight(): number {
  const [height, setHeight] = useState(() => window.innerHeight)
  useLayoutEffect(() => {
    const update = (): void => setHeight(window.innerHeight)
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return height
}

/**
 * NeXus: the room the page leaves for a bottom-docked terminal. It sits in the page column, right of the
 * projects list and just above the terminal bar, so the panel starts where the page starts and covers
 * nothing. It measures itself and the panel takes exactly its place.
 */
export function TerminalDockSpacer({ open }: { open: boolean }): React.JSX.Element {
  const state = useTerminalDockState()
  const viewportHeight = useViewportHeight()
  const ref = useRef<HTMLDivElement | null>(null)
  const reserved =
    open && state.dock === 'bottom'
      ? clampDockBottomHeight(state.bottomHeight, {
          width: window.innerWidth,
          height: viewportHeight
        })
      : 0

  useLayoutEffect(() => {
    const node = ref.current
    if (!node) {
      return
    }
    const publish = (): void => {
      const rect = node.getBoundingClientRect()
      setTerminalDockSlot({
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height
      })
    }
    publish()
    const observer = new ResizeObserver(publish)
    observer.observe(node)
    // The column can move without changing size (sidebar dragged, window resized).
    const column = node.parentElement
    if (column) {
      observer.observe(column)
    }
    window.addEventListener('resize', publish)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', publish)
      setTerminalDockSlot(null)
    }
  }, [])

  return (
    <div
      ref={ref}
      aria-hidden
      data-nexus-terminal-dock-spacer=""
      className="shrink-0"
      style={{ height: reserved }}
    />
  )
}
