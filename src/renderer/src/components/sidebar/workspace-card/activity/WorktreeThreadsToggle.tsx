import React, { useCallback } from 'react'
import { ChevronDown } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { createIndicatorHoverHandlers } from '../identity/worktree-card-header-items'
import { useHostRootKeys } from './use-worktree-agent-host-roots'
import { useAgentPresentation } from './useWorktreeAgentRows'
import { toggleWorktreeThreadsFold, useWorktreeThreadsFolded } from './worktree-threads-fold'

const stopPropagation = (event: React.SyntheticEvent): void => event.stopPropagation()

/** The chevron beside a branch's name that folds its threads away. */
export function WorktreeThreadsToggle({
  worktreeId,
  executionHostId,
  onHoverOpenChange,
  hasHoverDetails
}: {
  worktreeId: string
  executionHostId?: ExecutionHostId
  onHoverOpenChange: (open: boolean) => void
  hasHoverDetails: boolean
}): React.JSX.Element {
  const t = useTranslate()
  // The branch's details card would open over the chevron's tooltip.
  const hover = createIndicatorHoverHandlers(onHoverOpenChange, hasHoverDetails)
  const allRoots = useAgentPresentation(
    `roots\0${worktreeId}`,
    useCallback((p) => p.display.roots(worktreeId), [worktreeId])
  )
  const count = useHostRootKeys(worktreeId, executionHostId, allRoots).length
  const folded = useWorktreeThreadsFolded(worktreeId, executionHostId)
  const label = folded
    ? t('sidebar.threads.show', 'Show threads')
    : t('sidebar.threads.hide', 'Hide threads')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          draggable={false}
          data-worktree-threads-toggle=""
          data-worktree-card-identity-indicator=""
          {...hover}
          aria-label={label}
          aria-expanded={!folded}
          className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center gap-0.5 rounded-md px-1 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-worktree-sidebar-ring"
          onPointerDown={stopPropagation}
          onKeyDown={stopPropagation}
          onDoubleClick={stopPropagation}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            toggleWorktreeThreadsFold(worktreeId, executionHostId)
          }}
        >
          <ChevronDown
            aria-hidden
            className={cn(
              'size-3 transition-transform motion-reduce:transition-none',
              folded && '-rotate-90'
            )}
          />
          {folded ? <span className="text-2xs leading-none tabular-nums">{count}</span> : null}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
