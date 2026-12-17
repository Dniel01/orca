import { ListFilter, ListRestart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { BotAvatar } from './BotAvatar'
import type { BotProjectsFilter } from './bot-projects-filter'

/** Beside the Projects title: the face of the bot whose projects show, and the switch to every project. */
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
          size="xs"
          className="relative h-6 shrink-0 gap-1 px-1"
          aria-label={label}
          onClick={() => setLifted(!lifted)}
        >
          {lifted ? null : <BotAvatar bot={bot} className="size-5 rounded-[5px] text-2xs" />}
          <Icon className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {lifted ? null : (
          <span className="block font-semibold">
            {t('bots.projectsFilter.title', 'Projects of {{bot}}', { bot: bot.name })}
          </span>
        )}
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
