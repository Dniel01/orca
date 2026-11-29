import { MessagesSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

/** Opens the group's room without entering the drill from the full list. */
export function BotGroupRoundtableButton({ onOpen }: { onOpen: () => void }): React.JSX.Element {
  const t = useTranslate()
  const label = t('bots.groups.roundtable', 'Roundtable')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="shrink-0"
          aria-label={label}
          onClick={(event) => {
            event.stopPropagation()
            onOpen()
          }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <MessagesSquare className="size-3.5" strokeWidth={2.25} />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
