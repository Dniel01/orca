import { useEffect, useState } from 'react'
import { ArrowUp, Paperclip } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MENU_SURFACE_CLASS } from '@/components/ui/menu-surface'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { cn } from '@/lib/class-names'
import { addEdesignChatNote, sendEdesignChatText } from './edesign-chat-notes'
import { insertEdesignCommentToken } from './edesign-comment-composer'
import { formatEdesignComment } from './edesign-comment-token'

type NodeRef = { id: number | string; name: string }
type Popover = { x: number; y: number; nodes: NodeRef[] }
type FigcraftApi = {
  execute: (command: string, params: Record<string, unknown>) => Promise<unknown>
  request: (method: string, params: Record<string, unknown>) => Promise<unknown>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFigcraftApi(value: unknown): value is FigcraftApi {
  return (
    isRecord(value) &&
    'execute' in value &&
    typeof value.execute === 'function' &&
    'request' in value &&
    typeof value.request === 'function'
  )
}

function readFigcraftApi(guest: Window | null): FigcraftApi | null {
  if (guest === null || !('figcraft' in guest) || !isFigcraftApi(guest.figcraft)) {
    return null
  }
  return guest.figcraft
}

function selectionOf(value: unknown): (number | string)[] {
  if (!isRecord(value) || !Array.isArray(value.selection)) {
    return []
  }
  return value.selection.filter((id) => typeof id === 'number' || typeof id === 'string')
}

function pinPoint(node: Record<string, unknown>): { x: number; y: number } | null {
  const box = node.absoluteBounds
  if (isRecord(box) && typeof box.x === 'number' && typeof box.y === 'number') {
    const width = typeof box.width === 'number' ? box.width : 0
    const height = typeof box.height === 'number' ? box.height : 0
    return { x: box.x + width / 2, y: box.y + height / 2 }
  }
  if (typeof node.x === 'number' && typeof node.y === 'number') {
    return { x: node.x, y: node.y }
  }
  return null
}

async function readSelection(api: FigcraftApi): Promise<NodeRef[]> {
  const inspected = await api.request('document.inspect', { depth: 0, fields: ['name'] })
  const ids = selectionOf(inspected).slice(0, 8)
  const nodes: NodeRef[] = []
  for (const id of ids) {
    const node = await api.request('node.get', { id, fields: ['name'] })
    const name = isRecord(node) && typeof node.name === 'string' ? node.name : String(id)
    nodes.push({ id, name })
  }
  return nodes
}

async function pinComment(
  api: FigcraftApi,
  nodes: readonly NodeRef[],
  text: string
): Promise<void> {
  for (const node of nodes) {
    const detail = await api.request('node.get', {
      id: node.id,
      fields: ['absoluteBounds', 'x', 'y']
    })
    const point = isRecord(detail) ? pinPoint(detail) : null
    if (!point) {
      continue
    }
    await api.execute('comment.add', { x: point.x, y: point.y, text, anchor: node.id })
  }
}

function onCanvas(event: PointerEvent, frame: HTMLIFrameElement): boolean {
  const width = frame.clientWidth
  const height = frame.clientHeight
  return (
    event.clientX > width * 0.2 &&
    event.clientX < width * 0.78 &&
    event.clientY > 36 &&
    event.clientY < height - 72
  )
}

/** A comment box at the click, on the selected layer. Attach keeps it in the chat; Send delivers it now. */
export function EdesignSelectionComment({
  frame,
  filePath
}: {
  frame: HTMLIFrameElement | null
  filePath: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const [popover, setPopover] = useState<Popover | null>(null)
  const [draft, setDraft] = useState('')
  const text = draft.trim()

  useEffect(() => {
    if (!frame) {
      return
    }
    let down: { x: number; y: number } | null = null
    let timer = 0
    let raf = 0
    let doc: Document | null = null
    let alive = true
    const onDown = (event: PointerEvent): void => {
      down = { x: event.clientX, y: event.clientY }
    }
    const onUp = (event: PointerEvent): void => {
      const start = down
      down = null
      if (!start || !onCanvas(event, frame)) {
        return
      }
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) {
        return
      }
      const host = frame.parentElement?.getBoundingClientRect()
      const box = frame.getBoundingClientRect()
      if (!host) {
        return
      }
      const x = box.left + event.clientX - host.left
      const y = box.top + event.clientY - host.top
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const api = readFigcraftApi(frame.contentWindow)
        if (!api || !alive) {
          return
        }
        void readSelection(api)
          .then((nodes) => {
            if (!alive || nodes.length === 0) {
              return
            }
            setDraft('')
            setPopover({
              x: Math.min(Math.max(8, x), Math.max(8, host.width - 288)),
              y: Math.min(Math.max(8, y), Math.max(8, host.height - 168)),
              nodes
            })
          })
          .catch(() => undefined)
      }, 60)
    }
    const attach = (): void => {
      const next = frame.contentDocument
      if (!next || next === doc) {
        return
      }
      doc?.removeEventListener('pointerdown', onDown, true)
      doc?.removeEventListener('pointerup', onUp, true)
      doc = next
      doc.addEventListener('pointerdown', onDown, true)
      doc.addEventListener('pointerup', onUp, true)
    }
    let tries = 0
    const pump = (): void => {
      attach()
      tries += 1
      if (alive && !doc && tries < 90) {
        raf = window.requestAnimationFrame(pump)
      }
    }
    frame.addEventListener('load', attach)
    pump()
    return () => {
      alive = false
      window.cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      frame.removeEventListener('load', attach)
      doc?.removeEventListener('pointerdown', onDown, true)
      doc?.removeEventListener('pointerup', onUp, true)
    }
  }, [frame])

  if (!popover) {
    return null
  }

  const names = popover.nodes.map((node) => node.name).join(', ')
  const finish = (): void => {
    if (!text) {
      return
    }
    const api = readFigcraftApi(frame?.contentWindow ?? null)
    const note = addEdesignChatNote({ filePath, nodes: popover.nodes, text })
    insertEdesignCommentToken(note.id)
    setPopover(null)
    if (api) {
      void pinComment(api, popover.nodes, text).catch(() => undefined)
    }
  }
  const sendNow = (): void => {
    if (!text) {
      return
    }
    const api = readFigcraftApi(frame?.contentWindow ?? null)
    const message = formatEdesignComment({
      id: '',
      filePath,
      nodes: popover.nodes,
      text
    })
    void sendEdesignChatText(message).then((sent) => {
      if (sent) {
        setPopover(null)
      }
    })
    if (api) {
      void pinComment(api, popover.nodes, text).catch(() => undefined)
    }
  }

  return (
    <form
      className={cn(MENU_SURFACE_CLASS, 'absolute z-20 flex w-72 flex-col gap-1.5')}
      style={{ left: popover.x, top: popover.y }}
      onSubmit={(event) => {
        event.preventDefault()
        void finish()
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <p className="truncate px-1 text-xs text-muted-foreground">{names}</p>
      <textarea
        autoFocus
        rows={3}
        value={draft}
        placeholder={t('edesign.commentPlaceholder', 'What should change?')}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            (event.metaKey || event.ctrlKey) &&
            !isImeOwnedKeyboardEvent(event)
          ) {
            event.preventDefault()
            void finish()
          }
          if (event.key === 'Escape') {
            setPopover(null)
          }
        }}
        className="w-full resize-none bg-transparent px-1 text-xs text-foreground outline-none placeholder:text-muted-foreground"
      />
      <div className="flex justify-end gap-1.5">
        <Button
          type="submit"
          size="icon-sm"
          variant="outline"
          disabled={!text}
          aria-label={t(
            'auto.components.sidebar.SidebarFeedbackImageAttachments.attachImages',
            'Attach'
          )}
        >
          <Paperclip className="size-4" />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          disabled={!text}
          aria-label={t('artifacts.send', 'Send')}
          onClick={sendNow}
        >
          <ArrowUp className="size-4" />
        </Button>
      </div>
    </form>
  )
}
