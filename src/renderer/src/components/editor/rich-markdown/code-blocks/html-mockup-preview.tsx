import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { HtmlMockupCommentMenu, HtmlMockupNoteList, type MockupNote } from './html-mockup-comments'
import { useAppStore } from '@/store/index'
import { userNamedFileAccess } from '@/lib/files/access/local-file-access'
import { createNonSecureContextUuid } from '../../../../../../shared/identifiers/non-secure-context-uuid'
import {
  getHtmlMockupPickerSnapshot,
  retainHtmlMockupPicker,
  subscribeHtmlMockupPicker
} from './html-mockup-picker'

const USER_FILE = userNamedFileAccess()

type Composer = {
  selector: string
  label: string
  x: number
  y: number
}

const PICKER_SCRIPT = `<script data-artifact-picker>
(function () {
  var picked = null
  function paint(el, on) {
    if (!el || !el.style) return
    el.style.outline = on ? '2px solid #f3efe6' : ''
    el.style.outlineOffset = on ? '2px' : ''
  }
  function path(el) {
    if (el.id) return '#' + CSS.escape(el.id)
    var parts = []
    var node = el
    while (node && node.nodeType === 1 && node !== document.body) {
      var name = node.tagName.toLowerCase()
      var parent = node.parentElement
      if (parent) {
        var same = Array.prototype.filter.call(parent.children, function (child) {
          return child.tagName === node.tagName
        })
        if (same.length > 1) name += ':nth-of-type(' + (same.indexOf(node) + 1) + ')'
      }
      parts.unshift(name)
      node = parent
    }
    return parts.join(' > ')
  }
  document.addEventListener('mouseover', function (event) {
    if (!window.__artifactPick || event.target === picked) return
    paint(event.target, true)
  }, true)
  document.addEventListener('mouseout', function (event) {
    if (!window.__artifactPick || event.target === picked) return
    paint(event.target, false)
  }, true)
  document.addEventListener('click', function (event) {
    if (!window.__artifactPick) return
    event.preventDefault()
    event.stopPropagation()
    if (picked && picked !== event.target) paint(picked, false)
    picked = event.target
    paint(picked, true)
    var text = (picked.innerText || picked.getAttribute('aria-label') || '').trim().slice(0, 80)
    parent.postMessage({
      source: 'artifact-picker',
      selector: path(picked),
      label: (picked.tagName.toLowerCase() + (text ? ' ' + text : '')).trim(),
      x: event.clientX,
      y: event.clientY
    }, '*')
  }, true)
  window.addEventListener('message', function (event) {
    if (!event.data || event.data.source !== 'artifact-picker-host') return
    window.__artifactPick = event.data.picking === true
    document.documentElement.style.cursor = window.__artifactPick ? 'crosshair' : ''
    if (!window.__artifactPick && picked) {
      paint(picked, false)
      picked = null
    }
  })
})()
</script>`

function withElementPicker(html: string): string {
  if (html.includes('data-artifact-picker')) {
    return html
  }
  const bodyEnd = html.toLowerCase().lastIndexOf('</body>')
  if (bodyEnd === -1) {
    return `${html}${PICKER_SCRIPT}`
  }
  return `${html.slice(0, bodyEnd)}${PICKER_SCRIPT}${html.slice(bodyEnd)}`
}

async function queueComments(filePath: string, comments: readonly MockupNote[]): Promise<boolean> {
  const home = (await window.api.app.getFloatingTerminalCwd({})).trim()
  if (!home) {
    return false
  }
  const separator = home.includes('\\') ? '\\' : '/'
  const inbox = `${home}${separator}.cursor${separator}react-grab-inbox.jsonl`
  let existing = ''
  try {
    const file = await window.api.fs.readFile({ filePath: inbox, access: USER_FILE })
    existing = file.isBinary ? '' : file.content
  } catch {
    existing = ''
  }
  const lines = comments.map((comment) =>
    JSON.stringify({
      id: comment.id,
      comment: comment.text,
      component: comment.label,
      selector: comment.selector,
      element: filePath,
      at: Date.now()
    })
  )
  const prefix = existing && !existing.endsWith('\n') ? '\n' : ''
  const result = await window.api.fs.writeFile({
    filePath: inbox,
    content: `${existing}${prefix}${lines.join('\n')}\n`,
    access: USER_FILE
  })
  return result.ok
}

export function HtmlMockupPreview({
  html,
  hidden,
  onShowCode
}: {
  html: string
  hidden: boolean
  onShowCode: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const frameBoxRef = useRef<HTMLDivElement>(null)
  const filePath = useAppStore((state) => {
    const activeId = state.activeFileId
    if (!activeId) {
      return ''
    }
    return state.openFiles.find((file) => file.id === activeId)?.filePath ?? ''
  })
  const picking = useSyncExternalStore(
    subscribeHtmlMockupPicker,
    () => getHtmlMockupPickerSnapshot().picking,
    () => false
  )
  const [composer, setComposer] = useState<Composer | null>(null)
  const [notes, setNotes] = useState<MockupNote[]>([])
  const [pickedIds, setPickedIds] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (hidden) {
      return
    }
    return retainHtmlMockupPicker()
  }, [hidden])

  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      if (event.source !== frameRef.current?.contentWindow) {
        return
      }
      const data: unknown = event.data
      if (
        typeof data !== 'object' ||
        data === null ||
        !('source' in data) ||
        data.source !== 'artifact-picker'
      ) {
        return
      }
      const selector = 'selector' in data && typeof data.selector === 'string' ? data.selector : ''
      const label = 'label' in data && typeof data.label === 'string' ? data.label : selector
      const x = 'x' in data && typeof data.x === 'number' ? data.x : 16
      const y = 'y' in data && typeof data.y === 'number' ? data.y : 16
      if (!selector) {
        return
      }
      setComposer({ selector, label, x, y })
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ source: 'artifact-picker-host', picking }, '*')
  }, [picking])

  const picked = new Set(pickedIds)

  const annotate = (text: string): void => {
    if (!composer) {
      return
    }
    setNotes((current) => [
      ...current,
      {
        id: createNonSecureContextUuid(),
        selector: composer.selector,
        label: composer.label,
        text,
        sent: false
      }
    ])
    setComposer(null)
    setFailed(false)
  }

  const sendNotes = (pending: readonly MockupNote[]): void => {
    if (pending.length === 0 || sending) {
      return
    }
    setSending(true)
    setFailed(false)
    void queueComments(filePath, pending).then((ok) => {
      setSending(false)
      if (!ok) {
        setFailed(true)
        return
      }
      const sentIds = new Set(pending.map((note) => note.id))
      setNotes((current) =>
        current.map((note) => (sentIds.has(note.id) ? { ...note, sent: true } : note))
      )
      setPickedIds((current) => current.filter((id) => !sentIds.has(id)))
      setComposer(null)
    })
  }

  const sendDraft = (text: string): void => {
    if (!composer) {
      return
    }
    sendNotes([
      {
        id: createNonSecureContextUuid(),
        selector: composer.selector,
        label: composer.label,
        text,
        sent: false
      }
    ])
  }

  return (
    <div contentEditable={false} className={hidden ? 'hidden' : undefined}>
      <div ref={frameBoxRef} className="relative">
        <iframe
          ref={frameRef}
          title={t('components.native-chat.htmlPreview', 'HTML preview')}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={withElementPicker(html)}
          className="block h-64 w-full border-0 bg-background"
        />
        {composer ? (
          <HtmlMockupCommentMenu
            key={`${composer.selector}:${composer.x}:${composer.y}`}
            x={composer.x}
            y={composer.y}
            boundsWidth={frameBoxRef.current?.clientWidth ?? 0}
            label={composer.label}
            sending={sending}
            onAnnotate={annotate}
            onSend={sendDraft}
          />
        ) : null}
      </div>
      <div className="flex items-center gap-3 border-t border-border px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {picking ? t('artifacts.picking', 'Selecting') : ''}
        </span>
        <Button type="button" size="toolbar" variant="ghost-muted" onClick={onShowCode}>
          {t('components.native-chat.htmlViewCode', 'Code')}
        </Button>
      </div>
      <HtmlMockupNoteList
        notes={notes}
        pickedIds={picked}
        sending={sending}
        onToggle={(id, on) =>
          setPickedIds((current) =>
            on ? [...current, id] : current.filter((pickedId) => pickedId !== id)
          )
        }
        onSendPicked={() => sendNotes(notes.filter((note) => !note.sent && picked.has(note.id)))}
        onSendAll={() => sendNotes(notes.filter((note) => !note.sent))}
      />
      {failed ? (
        <p className="px-3 pb-1.5 text-2xs text-muted-foreground">
          {t('artifacts.sendFailed', 'Could not send.')}
        </p>
      ) : null}
    </div>
  )
}
