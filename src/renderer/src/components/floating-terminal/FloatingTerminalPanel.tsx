import { renderFloatingTerminalPanelSurface } from './FloatingTerminalPanelSurface'
import type { FloatingTerminalPanelProps } from './state/floating-terminal-panel-types'
import { useFloatingTerminalPanelController } from './use-floating-terminal-panel-controller'
import {
  useBrowserGuestPaintRetention,
  useWorktreeBrowserPageIds
} from '../browser-pane/host-guest/retention/browser-guest-paint-retention'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../shared/workspace/identity/floating-workspace-id'
import { useTranslate } from '../../i18n/use-translate'
import { useTerminalDock } from './dock/use-terminal-dock'
import { useOpenStraightToTerminal } from './dock/use-open-straight-to-terminal'

export function FloatingTerminalPanel(props: FloatingTerminalPanelProps): React.JSX.Element {
  const t = useTranslate()
  const surface = useFloatingTerminalPanelController(props)
  // An open panel is already visible; subscribe to guest paint retention only while closed.
  const needsGuestPaint = useBrowserGuestPaintRetention(
    useWorktreeBrowserPageIds(FLOATING_TERMINAL_WORKTREE_ID, !props.open)
  )
  const dockView = useTerminalDock(props.open)
  useOpenStraightToTerminal(props.open, surface.surface.kind === 'empty')
  return renderFloatingTerminalPanelSurface(surface, t, needsGuestPaint, dockView)
}
