import { useSyncExternalStore } from 'react'
import { MousePointer2 } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import {
  getHtmlMockupPickerSnapshot,
  subscribeHtmlMockupPicker,
  toggleHtmlMockupPicking
} from './html-mockup-picker'

const SERVER_SNAPSHOT = { picking: false, mounted: 0 }

export function HtmlMockupPickerButton(): React.JSX.Element | null {
  const t = useTranslate()
  const { picking, mounted } = useSyncExternalStore(
    subscribeHtmlMockupPicker,
    getHtmlMockupPickerSnapshot,
    () => SERVER_SNAPSHOT
  )
  if (mounted === 0) {
    return null
  }
  const label = picking ? t('artifacts.picking', 'Selecting') : t('artifacts.pick', 'Select')
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={`inline-flex h-[23px] min-w-[24px] shrink-0 items-center justify-center rounded-md border px-2 ${
              picking
                ? 'border-foreground/20 bg-foreground/10 text-foreground'
                : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground'
            }`}
            aria-pressed={picking}
            aria-label={label}
            onClick={toggleHtmlMockupPicking}
          >
            <MousePointer2 className="size-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
