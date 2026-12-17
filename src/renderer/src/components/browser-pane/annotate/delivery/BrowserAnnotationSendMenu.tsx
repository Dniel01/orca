import React from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  SendNotesButton,
  type SendNotesButtonSize
} from '@/components/editor/review-note-delivery/SendNotesButton'
import {
  NotesMenuCopyClearItems,
  useClearNotesConfirm
} from '@/components/editor/review-note-delivery/notes-copy-clear'
import { BrowserAnnotationSendMenuContent } from './BrowserAnnotationSendMenuContent'
import { preventAgentSendTargetOutsideDismiss } from './prevent-agent-send-target-outside-dismiss'
import type { BrowserAnnotationsClearRequest } from './use-browser-page-annotation-send'

const PICK_WIDTH_PX = 24

/** The browser's "Send N notes" button and menu; hidden when the page has no annotations. */
export function BrowserAnnotationSendMenu({
  annotationCount,
  sendableCount,
  open,
  onOpenChange,
  onSendToOpenChat,
  worktreeId,
  groupId,
  prompt,
  includePageDetails,
  onIncludePageDetailsChange,
  onPromptDelivered,
  onPromptHandedOff,
  canSendPrompt,
  onCopy,
  createClearRequest,
  size
}: {
  annotationCount: number
  sendableCount: number
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Sends to the chat on screen; false when there is none, and the list opens instead. */
  onSendToOpenChat: () => boolean
  worktreeId: string
  groupId: string
  prompt: string
  includePageDetails: boolean
  onIncludePageDetailsChange: (include: boolean) => void
  onPromptDelivered: () => void
  onPromptHandedOff: (delivered: Promise<unknown>) => void
  canSendPrompt: () => boolean
  onCopy: () => void
  createClearRequest: () => BrowserAnnotationsClearRequest
  size?: SendNotesButtonSize
}): React.JSX.Element | null {
  const t = useTranslate()
  const clearConfirm = useClearNotesConfirm()
  const pickLabel = t('browser.sendTargets.pick', 'Send to another bot or branch')
  return (
    <>
      {annotationCount > 0 ? (
        <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
          <span className="flex shrink-0">
            <SendNotesButton
              count={sendableCount}
              // An empty prompt means every annotation is already on its way.
              sending={!prompt}
              size={size}
              chevron={false}
              trailingWidth={PICK_WIDTH_PX}
              className="rounded-r-none"
              onClick={() => {
                if (!onSendToOpenChat()) {
                  onOpenChange(true)
                }
              }}
            />
            <DropdownMenuTrigger asChild>
              <Button
                size={size === 'sm' ? 'send-notes-sm' : 'send-notes'}
                className="rounded-l-none border-l border-primary-foreground/20 px-0 has-[>svg]:px-0"
                style={{ width: PICK_WIDTH_PX }}
                disabled={!prompt}
                aria-label={pickLabel}
                title={pickLabel}
              >
                <ChevronDown className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
          </span>
          <DropdownMenuContent
            align="start"
            className="min-w-[180px]"
            onInteractOutside={preventAgentSendTargetOutsideDismiss}
            onPointerDownOutside={preventAgentSendTargetOutsideDismiss}
          >
            <BrowserAnnotationSendMenuContent
              worktreeId={worktreeId}
              groupId={groupId}
              prompt={prompt}
              includePageDetails={includePageDetails}
              onIncludePageDetailsChange={onIncludePageDetailsChange}
              onPromptDelivered={onPromptDelivered}
              onPromptHandedOff={onPromptHandedOff}
              canSendPrompt={canSendPrompt}
            />
            <NotesMenuCopyClearItems
              onCopy={onCopy}
              onClear={() => clearConfirm.requestClear(createClearRequest())}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {clearConfirm.dialog}
    </>
  )
}
