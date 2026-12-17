import { Minimize2, Minus } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import {
  useFloatingWorkspaceShortcutLabel,
  withShortcutHint
} from '@/lib/keyboard/with-shortcut-hint'

type FloatingTerminalWindowControlsProps = {
  maximized: boolean
  onToggleMaximized: () => void
  onMinimize: () => void
}

const controlButtonClassName =
  'flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'

/**
 * NeXus: the panel header has no window buttons of its own. One shows only when nothing else on screen
 * does its job: Restore while maximized, Minimize when there is no bottom bar to press.
 */
export function FloatingTerminalWindowControls({
  maximized,
  onToggleMaximized,
  onMinimize
}: FloatingTerminalWindowControlsProps): React.JSX.Element | null {
  const t = useTranslate()
  const restoreShortcutLabel = useFloatingWorkspaceShortcutLabel('floatingWorkspace.maximize')
  const minimizeShortcutLabel = useFloatingWorkspaceShortcutLabel('floatingWorkspace.minimize')
  const hasBottomBar = useAppStoreKey(
    'settings',
    (settings) => settings?.floatingTerminalTriggerLocation === 'status-bar'
  )
  if (!maximized && hasBottomBar) {
    return null
  }
  const label = maximized
    ? t('auto.components.floating.terminal.FloatingTerminalWindowControls.b5686fee1e', 'Restore')
    : t('auto.components.floating.terminal.FloatingTerminalWindowControls.2f6054342c', 'Minimize')
  const Icon = maximized ? Minimize2 : Minus
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={controlButtonClassName}
          aria-label={label}
          data-floating-terminal-no-drag
          onClick={maximized ? onToggleMaximized : onMinimize}
        >
          <Icon className="size-4" strokeWidth={1.75} />
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {withShortcutHint(label, maximized ? restoreShortcutLabel : minimizeShortcutLabel)}
      </TooltipContent>
    </Tooltip>
  )
}
