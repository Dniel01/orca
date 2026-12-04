import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { RefObject } from 'react'
import { ArrowUp, MessageSquare, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { MENU_SURFACE_CLASS } from '@/components/ui/menu-surface'
import type { NativeChatComposerInput } from '@/components/native-chat/composer/editor/native-chat-composer-input'
import {
  getEdesignChatNotes,
  removeEdesignChatNotes,
  sendEdesignChatNotes,
  subscribeEdesignChatNotes
} from './edesign-chat-notes'
import {
  edesignCommentIds,
  edesignCommentToken,
  formatEdesignComment
} from './edesign-comment-token'
import {
  insertEdesignCommentToken,
  registerEdesignCommentComposer,
  stripEdesignCommentToken
} from './edesign-comment-composer'

type MenuPoint = { id: string; x: number; y: number }

function elementFromTarget(target: EventTarget | null): Element | null {
  return target instanceof Element ? target : null
}

/** Comment chips on top of the box, the same place screenshots sit. */
export function EdesignCommentRow({
  scopeKey,
  draft,
  inputRef
}: {
  scopeKey: string
  draft: string
  inputRef: RefObject<NativeChatComposerInput | null>
}): React.JSX.Element | null {
  const t = useTranslate()
  const notes = useSyncExternalStore(subscribeEdesignChatNotes, getEdesignChatNotes)
  const seen = useRef(new Set<string>())
  const draftRef = useRef(draft)
  draftRef.current = draft
  const menuRef = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<MenuPoint | null>(null)
  const shown = edesignCommentIds(draft).flatMap((id) => {
    const note = notes.find((item) => item.id === id)
    return note ? [note] : []
  })

  // A hot reload replaces the registrar, so the latest box is recorded on each render.
  registerEdesignCommentComposer(scopeKey, inputRef)
  useEffect(() => registerEdesignCommentComposer(scopeKey, inputRef), [inputRef, scopeKey])

  useEffect(() => {
    for (const note of notes) {
      if (draftRef.current.includes(edesignCommentToken(note.id)) || seen.current.has(note.id)) {
        continue
      }
      insertEdesignCommentToken(note.id)
    }
  }, [notes, scopeKey])

  useEffect(() => {
    const ids = edesignCommentIds(draft)
    for (const id of seen.current) {
      if (!ids.includes(id)) {
        seen.current.delete(id)
        removeEdesignChatNotes([id])
      }
    }
    for (const id of ids) {
      seen.current.add(id)
    }
  }, [draft])

  useEffect(() => {
    const open = (event: MouseEvent): void => {
      const chip = elementFromTarget(event.target)?.closest('[data-edesign-comment]')
      const id = chip?.getAttribute('data-edesign-comment')
      if (!id || !edesignCommentIds(draftRef.current).includes(id)) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      setMenu({ id, x: event.clientX, y: event.clientY })
    }
    window.addEventListener('contextmenu', open, true)
    return () => window.removeEventListener('contextmenu', open, true)
  }, [])

  useEffect(() => {
    if (!menu) {
      return
    }
    const close = (event: PointerEvent): void => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) {
        return
      }
      setMenu(null)
    }
    window.addEventListener('pointerdown', close, true)
    return () => window.removeEventListener('pointerdown', close, true)
  }, [menu])

  const sendOne = (id: string): void => {
    const note = notes.find((item) => item.id === id)
    if (!note) {
      return
    }
    void sendEdesignChatNotes([note.id], formatEdesignComment(note)).then((sent) => {
      if (sent) {
        stripEdesignCommentToken(note.id)
      }
    })
  }

  if (shown.length === 0 && !menu) {
    return null
  }

  return (
    <>
      {shown.length > 0 ? (
        <div data-edesign-comment-row="" className="mb-2 flex flex-wrap gap-2 px-1 pt-1.5">
          {shown.map((note) => (
            <div
              key={note.id}
              data-edesign-comment={note.id}
              className="relative h-14 max-w-44 shrink-0"
            >
              <div className="flex h-full items-center gap-2 rounded-md border border-border bg-background px-2">
                <MessageSquare className="size-4 shrink-0 text-muted-foreground" />
                <div className="flex min-w-0 flex-col text-xs">
                  <span className="truncate text-foreground">
                    {note.nodes.map((node) => node.name).join(', ')}
                  </span>
                  <span className="truncate text-muted-foreground">{note.text}</span>
                </div>
                <button
                  type="button"
                  aria-label={t('artifacts.send', 'Send')}
                  className="flex size-6 shrink-0 items-center justify-center rounded-md text-foreground hover:bg-accent"
                  onClick={(event) => {
                    event.stopPropagation()
                    sendOne(note.id)
                  }}
                >
                  <ArrowUp className="size-3.5" />
                </button>
              </div>
              <button
                type="button"
                aria-label={t(
                  'components.native-chat.composer.removeAttachment',
                  'Remove attachment'
                )}
                onClick={() => stripEdesignCommentToken(note.id)}
                className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full border border-border bg-chat-canvas text-muted-foreground shadow-xs hover:bg-accent hover:text-accent-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {menu
        ? createPortal(
            <div
              ref={menuRef}
              className={cn(MENU_SURFACE_CLASS, 'fixed z-50')}
              style={{ left: menu.x, top: menu.y }}
            >
              <button
                type="button"
                aria-label={t('artifacts.send', 'Send')}
                className="flex items-center px-2 py-1 text-foreground"
                onClick={() => {
                  const id = menu.id
                  setMenu(null)
                  sendOne(id)
                }}
              >
                <ArrowUp className="size-3.5" />
              </button>
            </div>,
            document.body
          )
        : null}
    </>
  )
}
