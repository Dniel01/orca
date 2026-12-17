import { ChevronDown, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { preventAgentSendTargetOutsideDismiss } from '../delivery/prevent-agent-send-target-outside-dismiss'
import { PALETTE_TOOLTIP_OFFSET_PX } from './palette-placement'

/** Annotate's palette actions: the note count, which opens the notes list, and Send with the agent menu. */
export function BrowserAnnotatePaletteNotes({
  count,
  short,
  onShowNotes,
  notesOpen,
  sendOpen,
  onSendOpenChange,
  onSendToOpenChat,
  sendDisabled,
  sendMenu,
  popupSide = 'top',
  tooltipOffset = PALETTE_TOOLTIP_OFFSET_PX
}: {
  count: number
  /** Narrow palette: the count without the word, Send as an icon. */
  short: boolean
  onShowNotes: () => void
  /** The notes list is open (the chip toggles it). */
  notesOpen: boolean
  sendOpen: boolean
  onSendOpenChange: (open: boolean) => void
  /** Sends to the chat on screen; false when there is none, and the list opens instead. */
  onSendToOpenChat: () => boolean
  sendDisabled: boolean
  /** The existing agent-target menu. */
  sendMenu: React.ReactNode
  popupSide?: 'top' | 'bottom'
  tooltipOffset?: number
}): React.JSX.Element {
  const t = useTranslate()
  const side = popupSide
  const menuOffset = tooltipOffset > PALETTE_TOOLTIP_OFFSET_PX ? tooltipOffset - 6 : 4
  const countLabel =
    count === 1
      ? t('browser.annotatePalette.noteCountOne', '1 note')
      : t('browser.annotatePalette.noteCount', '{{count}} notes', { count })
  const sendLabel = t('browser.sendTargets.openChat', 'Send to the open chat')
  const pickLabel = t('browser.sendTargets.pick', 'Send to another bot or branch')
  return (
    <>
      <Button
        size="xs"
        variant="ghost"
        className="shrink-0"
        onClick={onShowNotes}
        aria-expanded={notesOpen}
        data-browser-annotate-notes-chip
        // The narrow chip shows a bare number; its name still says what it counts.
        aria-label={countLabel}
        title={t('browser.annotatePalette.showNotes', 'Show notes')}
      >
        {short ? count : countLabel}
      </Button>
      <DropdownMenu modal={false} open={sendOpen} onOpenChange={onSendOpenChange}>
        <span className="flex shrink-0">
          <Button
            size={short ? 'icon-xs' : 'xs'}
            className="rounded-r-none"
            disabled={sendDisabled}
            aria-label={sendLabel}
            title={sendLabel}
            onClick={() => {
              if (!onSendToOpenChat()) {
                onSendOpenChange(true)
              }
            }}
          >
            <Send className="size-3.5" />
            {short ? null : t('auto.components.browser.pane.BrowserPane.ac39b9366b', 'Send')}
          </Button>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon-xs"
              className="rounded-l-none border-l border-primary-foreground/20"
              disabled={sendDisabled}
              aria-label={pickLabel}
              title={pickLabel}
            >
              <ChevronDown className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
        </span>
        <DropdownMenuContent
          align="end"
          side={side}
          sideOffset={menuOffset}
          className="min-w-[180px]"
          onInteractOutside={preventAgentSendTargetOutsideDismiss}
          onPointerDownOutside={preventAgentSendTargetOutsideDismiss}
        >
          {sendMenu}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
