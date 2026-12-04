import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { MENU_SURFACE_CLASS } from '@/components/ui/menu-surface'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'

const MENU_WIDTH = 280
const MENU_HEIGHT = 148

export type MockupNote = {
  id: string
  selector: string
  label: string
  text: string
  sent: boolean
}

export function HtmlMockupCommentMenu({
  x,
  y,
  boundsWidth,
  label,
  sending,
  onAnnotate,
  onSend
}: {
  x: number
  y: number
  boundsWidth: number
  label: string
  sending: boolean
  onAnnotate: (text: string) => void
  onSend: (text: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [draft, setDraft] = useState('')
  const text = draft.trim()
  const left = Math.min(Math.max(8, x), Math.max(8, boundsWidth - MENU_WIDTH - 8))
  const top = y + MENU_HEIGHT > 256 ? Math.max(8, y - MENU_HEIGHT) : y + 8

  return (
    <form
      className={cn(MENU_SURFACE_CLASS, 'absolute z-20')}
      style={{ left, top, width: MENU_WIDTH }}
      onSubmit={(event) => {
        event.preventDefault()
        if (text) {
          onSend(text)
        }
      }}
    >
      <p className="truncate px-1.5 pt-1 text-2xs text-muted-foreground">{label}</p>
      <textarea
        autoFocus
        value={draft}
        rows={3}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            (event.metaKey || event.ctrlKey) &&
            text &&
            !isImeOwnedKeyboardEvent(event)
          ) {
            event.preventDefault()
            onSend(text)
          }
        }}
        placeholder={t('artifacts.commentPlaceholder', 'Comment on this element')}
        className="w-full resize-none bg-transparent px-1.5 py-1 text-xs text-foreground outline-none placeholder:text-muted-foreground"
      />
      <div className="flex justify-end gap-1.5 px-1 pb-1">
        <Button
          type="button"
          size="toolbar"
          variant="outline"
          disabled={!text || sending}
          onClick={() => onAnnotate(text)}
        >
          {t('browser.toolbar.annotate', 'Annotate')}
        </Button>
        <Button type="submit" size="toolbar" disabled={!text || sending}>
          {t('artifacts.send', 'Send')}
        </Button>
      </div>
    </form>
  )
}

export function HtmlMockupNoteList({
  notes,
  pickedIds,
  sending,
  onToggle,
  onSendPicked,
  onSendAll
}: {
  notes: readonly MockupNote[]
  pickedIds: ReadonlySet<string>
  sending: boolean
  onToggle: (id: string, on: boolean) => void
  onSendPicked: () => void
  onSendAll: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (notes.length === 0) {
    return null
  }
  const unsent = notes.filter((note) => !note.sent)
  return (
    <div className="border-t border-border">
      <ul>
        {notes.map((note) => (
          <li key={note.id} className="flex items-start gap-2 px-3 py-1.5">
            {note.sent ? (
              <span className="mt-0.5 size-4 shrink-0" />
            ) : (
              <Checkbox
                className="mt-0.5"
                checked={pickedIds.has(note.id)}
                aria-label={note.text}
                onCheckedChange={(checked) => onToggle(note.id, checked === true)}
              />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-2xs text-muted-foreground">{note.label}</span>
              <span className="block text-xs text-foreground">{note.text}</span>
            </span>
            {note.sent ? (
              <span className="text-2xs text-muted-foreground">{t('artifacts.sent', 'Sent')}</span>
            ) : null}
          </li>
        ))}
      </ul>
      {unsent.length > 0 ? (
        <div className="flex justify-end gap-2 px-3 py-1.5">
          <Button
            type="button"
            size="toolbar"
            variant="outline"
            disabled={sending || unsent.every((note) => !pickedIds.has(note.id))}
            onClick={onSendPicked}
          >
            {t('artifacts.send', 'Send')}
          </Button>
          <Button type="button" size="toolbar" disabled={sending} onClick={onSendAll}>
            {t('artifacts.sendAll', 'Send all')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
