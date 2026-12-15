import { useRef } from 'react'
import { clampDockBottomHeight, clampDockRightWidth } from './terminal-dock-bounds'
import {
  getTerminalDockState,
  setTerminalDockState,
  type TerminalDock
} from './terminal-dock-state'

/** The one edge a docked panel can be dragged by: its top when below, its left when beside. */
export function TerminalDockResizeEdge({
  dock
}: {
  dock: Exclude<TerminalDock, 'floating'>
}): React.JSX.Element {
  const dragRef = useRef<{ pointerId: number; start: number; size: number } | null>(null)
  const vertical = dock === 'bottom'

  return (
    <div
      role="separator"
      aria-orientation={vertical ? 'horizontal' : 'vertical'}
      aria-label={vertical ? 'Cambiar la altura de la terminal' : 'Cambiar el ancho de la terminal'}
      data-nexus-terminal-dock-edge
      className={`group absolute z-20 ${vertical ? 'inset-x-0 -top-1 h-2 cursor-row-resize' : 'inset-y-0 -left-1 w-2 cursor-col-resize'}`}
      onPointerDown={(event) => {
        if (event.button !== 0) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
        const state = getTerminalDockState()
        dragRef.current = {
          pointerId: event.pointerId,
          start: vertical ? event.clientY : event.clientX,
          size: vertical ? state.bottomHeight : state.rightWidth
        }
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) {
          return
        }
        const viewport = { width: window.innerWidth, height: window.innerHeight }
        if (vertical) {
          const next = drag.size + (drag.start - event.clientY)
          setTerminalDockState({ bottomHeight: clampDockBottomHeight(next, viewport) })
        } else {
          const next = drag.size + (drag.start - event.clientX)
          setTerminalDockState({ rightWidth: clampDockRightWidth(next, viewport) })
        }
      }}
      onPointerUp={(event) => {
        if (dragRef.current?.pointerId === event.pointerId) {
          dragRef.current = null
        }
      }}
      onPointerCancel={() => {
        dragRef.current = null
      }}
      onDoubleClick={() => {
        // Double-click puts the panel back to its usual size.
        setTerminalDockState(vertical ? { bottomHeight: 340 } : { rightWidth: 560 })
      }}
    >
      <div
        className={`absolute rounded-full bg-transparent transition-colors group-hover:bg-[#8AB4FF] ${vertical ? 'inset-x-0 top-[3px] h-[2px]' : 'inset-y-0 left-[3px] w-[2px]'}`}
      />
    </div>
  )
}
