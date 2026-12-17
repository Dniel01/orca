// NeXus canvas (Lienzo): a mockup shown live at the owner's screen sizes, edited by hand with the
// properties panel, and annotated with numbered notes agents can read.
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import { sendEdesignChatText } from '../edesign/edesign-chat-notes'
import { LienzoNotesPanel, lienzoNotesForAgent, type LienzoDraftNote } from './LienzoNotesPanel'
import { LienzoPropertiesPanel, type LienzoSelection } from './LienzoPropertiesPanel'
import { LienzoToolbar } from './LienzoToolbar'
import { LIENZO_VIEWPORTS, lienzoScale, type LienzoViewportId } from './lienzo-viewports'
import { useLienzoEditing } from './use-lienzo-editing'
import { useLienzoFiles } from './use-lienzo-files'
import { useLienzoFrame, type LienzoFrameEvent, type LienzoMode } from './use-lienzo-frame'

function useRoom(): [React.RefObject<HTMLDivElement | null>, { width: number; height: number }] {
  const ref = useRef<HTMLDivElement | null>(null)
  const [room, setRoom] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        setRoom({ width: entry.contentRect.width, height: entry.contentRect.height })
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, room]
}

export function LienzoCanvas({
  file,
  connectionId,
  content,
  onContentChange,
  onSave
}: {
  file: OpenFile
  connectionId?: string
  content: string
  onContentChange: (content: string) => void
  onSave: (content: string) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const [viewport, setViewport] = useState<LienzoViewportId>('fit')
  const [mode, setMode] = useState<LienzoMode>('edit')
  const [selection, setSelection] = useState<LienzoSelection | null>(null)
  const [draft, setDraft] = useState<LienzoDraftNote | null>(null)
  const [pinned, setPinned] = useState(true)
  const editing = useLienzoEditing({ content, onContentChange })
  const files = useLienzoFiles(file.filePath, connectionId)
  const [roomRef, room] = useRoom()
  const contentRef = useRef(content)
  contentRef.current = content

  const onEvent = useCallback(
    (event: LienzoFrameEvent): void => {
      if (event.type === 'select') {
        setSelection(event.selection)
      } else if (event.type === 'deselect') {
        setSelection(null)
      } else if (event.type === 'text') {
        editing.apply(event.id, { styles: {}, text: event.text })
      } else if (event.type === 'comment') {
        setDraft({ id: event.id, label: event.label })
      } else if (event.type === 'save') {
        void onSave(contentRef.current)
      } else if (event.type === 'undo') {
        editing.undo()
      }
    },
    [editing, onSave]
  )

  const frame = useLienzoFrame({
    mockupPath: file.filePath,
    connectionId,
    source: editing.pageSource,
    mode,
    pins: files.pins,
    onEvent
  })

  useEffect(() => {
    setSelection(null)
  }, [editing.pageSource])

  const changeMode = (next: LienzoMode): void => {
    setMode(next)
    setSelection(null)
    if (next !== 'comment') {
      setDraft(null)
    }
  }

  const changeStyle = (property: string, value: string | null): void => {
    if (!selection) {
      return
    }
    frame.send({ type: 'style', id: selection.id, property, value })
    editing.apply(selection.id, { styles: { [property]: value } })
  }

  const reload = (): void => {
    editing.resync()
    frame.reload()
    files.refresh()
  }

  const size = LIENZO_VIEWPORTS.find((item) => item.id === viewport)?.size ?? null
  const scale = lienzoScale(size, { width: room.width - 32, height: room.height - 32 })
  const openNotes = files.notes.filter((note) => note.status === 'open').length
  const sidePanel =
    mode === 'comment' ? (
      <LienzoNotesPanel
        notes={files.notes}
        draft={draft}
        onCancelDraft={() => setDraft(null)}
        onAddDraft={(text) => {
          if (!draft) {
            return
          }
          void files.addNote({ anchor: draft.id, element: draft.label, text }).then((ok) => {
            if (!ok) {
              toast.error(t('lienzo.noteFailed', 'The note could not be saved.'))
            }
          })
          setDraft(null)
        }}
        onToggleResolved={(note) => void files.toggleNote(note)}
        onFocusNote={(note) => {
          if (note.anchor !== null) {
            frame.send({ type: 'select', id: note.anchor })
          } else if (note.selector) {
            frame.send({ type: 'select', id: null, selector: note.selector })
          }
        }}
        onCopyForAgent={() => {
          const text = lienzoNotesForAgent(file.relativePath, files.notes)
          void sendEdesignChatText(text).then(async (sent) => {
            if (sent) {
              toast.success(t('lienzo.notesSent', 'Notes sent to the chat.'))
              return
            }
            await window.api.ui.writeClipboardText(text)
            toast.success(t('lienzo.notesCopied', 'Notes copied for the agent.'))
          })
        }}
      />
    ) : mode === 'edit' && selection ? (
      <LienzoPropertiesPanel
        selection={selection}
        pinned={pinned}
        onTogglePin={() => setPinned((value) => !value)}
        onSelectParent={() => {
          if (selection.parentId !== null) {
            frame.send({ type: 'select', id: selection.parentId })
          }
        }}
        onChange={changeStyle}
      />
    ) : null
  const docked = sidePanel !== null && (mode === 'comment' || pinned)

  return (
    <div className="@container flex h-full min-h-0 flex-col">
      <LienzoToolbar
        viewport={viewport}
        onViewport={setViewport}
        mode={mode}
        onMode={changeMode}
        openNotes={openNotes}
        canUndo={editing.canUndo}
        onUndo={editing.undo}
        mockupPath={file.relativePath}
        onReload={reload}
        versions={files.versions}
        onSaveVersion={() => {
          void files.saveVersion(contentRef.current).then((name) => {
            if (name) {
              toast.success(t('lienzo.versionSaved', 'Copy kept as {{name}}.', { name }))
            } else {
              toast.error(t('lienzo.versionFailed', 'The copy could not be kept.'))
            }
          })
        }}
        onRestoreVersion={(name) => {
          void files.readVersion(name).then((text) => {
            if (text !== null) {
              editing.replace(text)
            }
          })
        }}
      />
      <div className="flex min-h-0 flex-1 @max-[44rem]:flex-col">
        <div ref={roomRef} className="relative min-w-0 flex-1 overflow-hidden bg-muted">
          {frame.page === null ? null : (
            <div
              className={cn(
                'absolute origin-top-left bg-white',
                !size && 'inset-0',
                size && 'border border-border'
              )}
              style={
                size
                  ? {
                      width: size.width,
                      height: size.height,
                      left: Math.max(16, (room.width - size.width * scale) / 2),
                      top: 16,
                      transform: `scale(${scale})`
                    }
                  : undefined
              }
            >
              <iframe
                ref={frame.frameRef}
                title={file.relativePath}
                srcDoc={frame.page}
                // Never allow-same-origin: the mockup must not reach the app.
                sandbox="allow-scripts allow-forms allow-modals"
                className="size-full border-0"
              />
            </div>
          )}
          {sidePanel && !docked ? (
            <div className="absolute top-3 right-3 bottom-3 w-80 max-w-[calc(100%-1.5rem)] overflow-hidden rounded-md border border-border">
              {sidePanel}
            </div>
          ) : null}
        </div>
        {docked ? (
          <div className="w-80 shrink-0 border-l border-border @max-[44rem]:h-2/5 @max-[44rem]:w-full @max-[44rem]:border-t @max-[44rem]:border-l-0">
            {sidePanel}
          </div>
        ) : null}
      </div>
    </div>
  )
}
