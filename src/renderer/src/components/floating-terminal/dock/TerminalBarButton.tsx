import { SquareTerminal } from 'lucide-react'
import React from 'react'
import { TOGGLE_FLOATING_TERMINAL_EVENT } from '@/components/floating-terminal/workspace/floating-workspace-open-intent'

type TerminalBarButtonProps = {
  open: boolean
  /** Shortcut text such as "Ctrl+`"; hidden when empty. */
  shortcut: string | null | undefined
  hasNewActivity: boolean
}

/**
 * NeXus: the bottom bar's labeled "Terminal" button. Dani asked for a clear word, not a bare icon,
 * so it reads "Terminal" at a glance and shows when the panel is open. Solid colors only.
 */
export function TerminalBarButton({
  open,
  shortcut,
  hasNewActivity
}: TerminalBarButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      data-floating-terminal-toggle
      data-nexus-terminal-bar-button
      aria-pressed={open}
      aria-label={open ? 'Cerrar la terminal' : 'Abrir la terminal'}
      title={open ? 'Cerrar la terminal' : 'Abrir la terminal'}
      onClick={() => {
        window.dispatchEvent(new CustomEvent(TOGGLE_FLOATING_TERMINAL_EVENT))
      }}
      className={[
        'relative -my-px inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 px-2.5',
        'text-[12px] font-medium leading-none transition-colors',
        open
          ? 'bg-[#1F2630] text-[#E6EDF3]'
          : 'text-[#C9D1D9] hover:bg-[#1A1F27] hover:text-[#E6EDF3]'
      ].join(' ')}
    >
      {open ? <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-[#8AB4FF]" /> : null}
      <SquareTerminal className="size-3.5 text-[#8AB4FF]" />
      <span>Terminal</span>
      {shortcut ? (
        <span className="font-mono text-[10px] font-normal text-[#7D8590]">{shortcut}</span>
      ) : null}
      {hasNewActivity ? (
        <span
          aria-hidden
          data-floating-terminal-attention
          className="size-1.5 rounded-full bg-amber-500"
        />
      ) : null}
    </button>
  )
}
