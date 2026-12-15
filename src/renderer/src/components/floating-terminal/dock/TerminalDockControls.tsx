import { PanelBottom, PanelRight, PictureInPicture2 } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  setTerminalDockState,
  useTerminalDockState,
  type TerminalDock
} from './terminal-dock-state'

const DOCK_OPTIONS: { dock: TerminalDock; label: string; Icon: typeof PanelBottom }[] = [
  { dock: 'bottom', label: 'Terminal abajo', Icon: PanelBottom },
  { dock: 'right', label: 'Terminal al lado', Icon: PanelRight },
  { dock: 'floating', label: 'Terminal flotando', Icon: PictureInPicture2 }
]

/** NeXus: three loose icons that move the terminal below, beside, or into its own floating window. */
export function TerminalDockControls(): React.JSX.Element {
  const { dock: current } = useTerminalDockState()
  return (
    <div className="flex items-center gap-0.5" data-floating-terminal-no-drag>
      {DOCK_OPTIONS.map(({ dock, label, Icon }) => {
        const active = dock === current
        return (
          <Tooltip key={dock}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={label}
                aria-pressed={active}
                onClick={() => setTerminalDockState({ dock })}
                className={`flex size-7 items-center justify-center rounded-md transition-colors ${active ? 'text-[#8AB4FF]' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}
              >
                <Icon className="size-4" strokeWidth={1.75} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {label}
            </TooltipContent>
          </Tooltip>
        )
      })}
      <span className="mx-1 h-4 w-px bg-border" aria-hidden />
    </div>
  )
}
