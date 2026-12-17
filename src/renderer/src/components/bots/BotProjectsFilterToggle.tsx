import { ListFilter, ListRestart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { BotProjectsFilter } from './bot-projects-filter'

/** Beside the Projects title: every project, or only the followed bot's. */
export function BotProjectsFilterToggle({
  filter
}: {
  filter: BotProjectsFilter
}): React.JSX.Element {
  const t = useTranslate()
  const { bot, lifted, setLifted } = filter
  const label = lifted
    ? t('bots.projectsFilter.onlyBot', 'Show only the projects of {{bot}}', { bot: bot.name })
    : t('bots.projectsFilter.showAll', 'Show all projects')
  const Icon = lifted ? ListFilter : ListRestart
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          className="relative shrink-0"
          aria-label={label}
          onClick={() => setLifted(!lifted)}
        >
          <Icon className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
