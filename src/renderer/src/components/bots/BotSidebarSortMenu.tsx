import React, { useState } from 'react'
import { ArrowDownUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import {
  BOT_SIDEBAR_SORT_CHOICES,
  type BotSidebarSortBy
} from '../../../../shared/bots/bot-sidebar-view'

// Take the render's t: React Compiler caches the choices on their inputs, so module translate()
// here kept the sort menu in the previous language after a switch.
const SORT_LABELS: Record<BotSidebarSortBy, (t: Translate) => string> = {
  manual: (t) => t('bots.options.sortCustom', 'Custom'),
  smart: (t) => t('bots.options.sortSmart', 'Agent Activity'),
  recent: (t) => t('bots.options.sortRecent', 'Recent'),
  name: (t) => t('bots.options.sortName', 'Name')
}
const SORT_DESCRIPTIONS: Record<BotSidebarSortBy, (t: Translate) => string> = {
  manual: (t) =>
    t(
      'bots.options.sortCustomDescription',
      'Drag bots and groups where you want. They stay there.'
    ),
  smart: (t) =>
    t('bots.options.sortSmartDescription', 'Bots that need you, then most recent activity.'),
  recent: (t) => t('bots.options.sortRecentDescription', 'The last one active goes first.'),
  name: (t) => t('bots.options.sortNameDescription', 'From A to Z.')
}

/** The Bots header's Sort: the presets, or the order the owner drags the bots into. */
export function BotSidebarSortMenu(): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const hasOpened = useLatchedOpen(open)
  const sortBy = useAppStore((s) => s.botSidebarView.sortBy)
  const label = t('bots.options.sortButton', 'Sort bots · {{order}}', {
    order: SORT_LABELS[sortBy](t)
  })
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              className="shrink-0"
              aria-label={label}
              data-bot-sidebar-sort=""
            >
              <ArrowDownUp className="size-3.5" strokeWidth={2.25} />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {label}
        </TooltipContent>
      </Tooltip>
      {hasOpened ? (
        <DropdownMenuContent side="right" align="start" sideOffset={8} className="w-64">
          <DropdownMenuRadioGroup
            value={sortBy}
            onValueChange={(next) => {
              const choice = BOT_SIDEBAR_SORT_CHOICES.find(({ id }) => id === next)
              if (choice) {
                appStoreActions.setBotSidebarView({ sortBy: choice.id })
              }
            }}
          >
            {BOT_SIDEBAR_SORT_CHOICES.map(({ id }) => (
              <DropdownMenuRadioItem key={id} value={id} indicator="check">
                <span className="flex min-w-0 flex-col py-0.5">
                  <span>{SORT_LABELS[id](t)}</span>
                  <span className="text-xs text-muted-foreground">{SORT_DESCRIPTIONS[id](t)}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  )
}
