import { PanelBottom, PanelRight } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { setTerminalDockState, useTerminalDockState } from './terminal-dock-state'

/** NeXus: one switch. It shows where the terminal will go: beside when it is below, below otherwise. */
export function TerminalDockControls(): React.JSX.Element {
  const { dock } = useTerminalDockState()
  const next = dock === 'bottom' ? 'right' : 'bottom'
  const label = next === 'right' ? 'Pasar la terminal al lado' : 'Pasar la terminal abajo'
  const Icon = next === 'right' ? PanelRight : PanelBottom
  return (
    <div className="flex items-center" data-floating-terminal-no-drag>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            data-nexus-terminal-dock-switch=""
            onClick={() => setTerminalDockState({ dock: next })}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Icon className="size-4" strokeWidth={1.75} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {label}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
