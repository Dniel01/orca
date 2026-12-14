// NeXus canvas: the notes pinned to the mockup. Numbers match the stickers on the page; a new note
// is written here after clicking an element in note mode.
import { useEffect, useRef, useState } from 'react'
import { Check, RotateCcw, Send, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { cn } from '@/lib/class-names'
import { LienzoIconAction } from './LienzoIconAction'
import type { LienzoComment } from './lienzo-comments'

export type LienzoDraftNote = { id: number; label: string }

/** Open notes as an agent reads them: which element, and what to change. */
export function lienzoNotesForAgent(mockupPath: string, notes: readonly LienzoComment[]): string {
  const open = notes.filter((note) => note.status === 'open')
  const lines = open.map(
    (note, index) =>
      `${index + 1}. [${note.element}] (data-nx-id ${note.anchor ?? '?'})${note.from === 'client' ? ' (client)' : ''}: ${note.text}`
  )
  return `Notes on the mockup ${mockupPath}:\n${lines.join('\n')}`
}

function DraftNote({
  draft,
  onAdd,
  onCancel
}: {
  draft: LienzoDraftNote
  onAdd: (text: string) => void
  onCancel: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement | null>(null)
  useEffect(() => field.current?.focus(), [draft.id])
  const add = (): void => {
    if (text.trim()) {
      onAdd(text.trim())
    }
  }
  return (
    <div className="rounded-md border border-border bg-background p-2">
      <p className="mb-1 truncate font-mono text-2xs text-muted-foreground">{draft.label}</p>
      <textarea
        ref={field}
        value={text}
        rows={3}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (isImeOwnedKeyboardEvent(event)) {
            return
          }
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            add()
          } else if (event.key === 'Escape') {
            onCancel()
          }
        }}
        placeholder={t('lienzo.notePlaceholder', 'What should change here?')}
        className="w-full resize-none bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
      />
      <div className="flex justify-end gap-1">
        <LienzoIconAction label={t('lienzo.cancel', 'Cancel')} onClick={onCancel}>
          <X className="size-4" />
        </LienzoIconAction>
        <LienzoIconAction
          label={t('lienzo.addNote', 'Add note')}
          onClick={add}
          disabled={!text.trim()}
        >
          <Check className="size-4" />
        </LienzoIconAction>
      </div>
    </div>
  )
}

export function LienzoNotesPanel({
  notes,
  draft,
  onAddDraft,
  onCancelDraft,
  onToggleResolved,
  onFocusNote,
  onCopyForAgent
}: {
  notes: readonly LienzoComment[]
  draft: LienzoDraftNote | null
  onAddDraft: (text: string) => void
  onCancelDraft: () => void
  onToggleResolved: (note: LienzoComment) => void
  onFocusNote: (note: LienzoComment) => void
  onCopyForAgent: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const openCount = notes.filter((note) => note.status === 'open').length
  let number = 0
  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <span className="text-2xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t('lienzo.notes', 'Notes')}
        </span>
        <LienzoIconAction
          label={t('lienzo.copyForAgent', 'Send the open notes to the agent')}
          onClick={onCopyForAgent}
          disabled={openCount === 0}
        >
          <Send className="size-4" />
        </LienzoIconAction>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto px-3 pb-3 scrollbar-sleek">
        {draft ? <DraftNote draft={draft} onAdd={onAddDraft} onCancel={onCancelDraft} /> : null}
        {notes.length === 0 && !draft ? (
          <p className="text-[13px] text-muted-foreground">
            {t('lienzo.notesEmpty', 'Click any part of the page to pin a note to it.')}
          </p>
        ) : null}
        {notes.map((note) => {
          const open = note.status === 'open'
          const shown = open ? ++number : null
          return (
            <div
              key={note.thread}
              className={cn(
                'group flex gap-2 rounded-md border border-border p-2',
                !open && 'opacity-60'
              )}
            >
              <button
                type="button"
                onClick={() => onFocusNote(note)}
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-black',
                  note.from === 'client' ? 'bg-amber-500' : 'bg-yellow-400',
                  !open && 'bg-muted text-muted-foreground'
                )}
              >
                {shown ?? <Check className="size-3" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] whitespace-pre-wrap">{note.text}</p>
                <p className="mt-0.5 truncate text-2xs text-muted-foreground">
                  {note.from === 'client'
                    ? t('lienzo.fromClient', 'Client')
                    : note.author === 'owner'
                      ? t('lienzo.you', 'You')
                      : note.author}{' '}
                  · {note.element}
                </p>
              </div>
              <LienzoIconAction
                label={open ? t('lienzo.resolve', 'Mark as done') : t('lienzo.reopen', 'Reopen')}
                onClick={() => onToggleResolved(note)}
              >
                {open ? <Check className="size-4" /> : <RotateCcw className="size-4" />}
              </LienzoIconAction>
            </div>
          )
        })}
      </div>
    </div>
  )
}
