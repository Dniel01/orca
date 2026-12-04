import { userNamedFileAccess } from '@/lib/files/access/local-file-access'

const COMMENT_KEY = 'react-grab-comment-items'
const SENT_KEY = 'react-grab-agent-sent-ids'
const SNIPPET_LIMIT = 1200
const USER_FILE = userNamedFileAccess()
const TRAY = 'data-react-grab-note-tray'

type GrabComment = {
  id?: string
  commentText?: string
  componentName?: string
  elementName?: string
  tagName?: string
  elementSelectors?: string[]
}

type ReadyComment = GrabComment & { id: string; commentText: string }

type AgentNote = {
  id: string
  comment: string
  component: string
  selector: string
  element: string
  at: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function notePath(home: string, name: string): string {
  const separator = home.includes('\\') ? '\\' : '/'
  return `${home}${separator}.cursor${separator}${name}`
}

function readSentIds(): Set<string> {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(SENT_KEY) ?? '[]')
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

function rememberSent(ids: Set<string>): void {
  sessionStorage.setItem(SENT_KEY, JSON.stringify([...ids]))
}

function readComments(): GrabComment[] {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(COMMENT_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function isReadyComment(item: GrabComment): item is ReadyComment {
  return (
    typeof item.id === 'string' &&
    typeof item.commentText === 'string' &&
    item.commentText.trim() !== ''
  )
}

function elementSnippet(selector: string): string {
  if (!selector) {
    return ''
  }
  try {
    return document.querySelector(selector)?.outerHTML.slice(0, SNIPPET_LIMIT) ?? ''
  } catch {
    return ''
  }
}

async function cursorNotePaths(): Promise<{ inbox: string; sent: string } | null> {
  // An empty request resolves to the home directory. The inbox lives in ~/.cursor, outside project roots.
  const home = (await window.api.app.getFloatingTerminalCwd({})).trim()
  if (!home) {
    return null
  }
  return {
    inbox: notePath(home, 'react-grab-inbox.jsonl'),
    sent: notePath(home, 'react-grab-inbox-sent.jsonl')
  }
}

async function readFiledIds(filePath: string): Promise<Set<string>> {
  try {
    const file = await window.api.fs.readFile({ filePath, access: USER_FILE })
    if (file.isBinary) {
      return new Set()
    }
    const ids = new Set<string>()
    for (const line of file.content.split('\n')) {
      if (!line.trim()) {
        continue
      }
      try {
        const note: unknown = JSON.parse(line)
        if (isRecord(note) && typeof note.id === 'string' && note.id) {
          ids.add(note.id)
        }
      } catch {
        // A broken line does not block the notes around it.
      }
    }
    return ids
  } catch {
    return new Set()
  }
}

async function appendNotes(filePath: string, notes: AgentNote[]): Promise<boolean> {
  let existing = ''
  try {
    const file = await window.api.fs.readFile({ filePath, access: USER_FILE })
    existing = file.isBinary ? '' : file.content
  } catch {
    existing = ''
  }
  const prefix = existing && !existing.endsWith('\n') ? '\n' : ''
  const result = await window.api.fs.writeFile({
    filePath,
    content: `${existing}${prefix}${notes.map((note) => JSON.stringify(note)).join('\n')}\n`,
    access: USER_FILE
  })
  return result.ok
}

function showStatus(text: string): void {
  const node = document.createElement('div')
  node.setAttribute('role', 'status')
  node.textContent = text
  node.style.cssText = [
    'position:fixed',
    'z-index:2147483647',
    'right:16px',
    'bottom:16px',
    'max-width:280px',
    'padding:10px 12px',
    'border:1px solid var(--sidebar-border)',
    'border-radius:8px',
    'background:var(--sidebar)',
    'color:var(--foreground)',
    'font:12px/1.4 var(--font-sans, sans-serif)'
  ].join(';')
  document.body.appendChild(node)
  window.setTimeout(() => node.remove(), 4200)
}

function drafts(): ReadyComment[] {
  const sent = readSentIds()
  return readComments()
    .filter(isReadyComment)
    .filter((item) => !sent.has(item.id))
}

function toNote(item: ReadyComment): AgentNote {
  const selector = item.elementSelectors?.[0] ?? ''
  return {
    id: item.id,
    comment: item.commentText.trim(),
    component: item.componentName || item.elementName || item.tagName || '',
    selector,
    element: elementSnippet(selector),
    at: Date.now()
  }
}

let publishing = false

async function sendDrafts(ids: readonly string[]): Promise<void> {
  if (publishing || ids.length === 0) {
    return
  }
  const wanted = new Set(ids)
  const pending = drafts().filter((item) => wanted.has(item.id))
  if (pending.length === 0) {
    return
  }
  publishing = true
  try {
    const paths = await cursorNotePaths()
    if (!paths || !(await appendNotes(paths.inbox, pending.map(toNote)))) {
      showStatus('No se pudo enviar. Se quedan en la lista.')
      return
    }
    const sent = readSentIds()
    for (const item of pending) {
      sent.add(item.id)
    }
    rememberSent(sent)
    attachSendControls()
    showStatus(
      pending.length === 1 ? 'Enviada. Empiezo ya.' : `${pending.length} enviadas. Empiezo ya.`
    )
  } catch {
    showStatus('No se pudo enviar. Se quedan en la lista.')
  } finally {
    publishing = false
  }
}

function grabElements(selector: string): Element[] {
  const found: Element[] = []
  const visit = (root: ParentNode): void => {
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) {
        visit(el.shadowRoot)
      }
      if (el.matches(selector)) {
        found.push(el)
      }
    }
  }
  visit(document)
  return found
}

function sendButton(label: string, onClick: () => void): HTMLButtonElement {
  const node = document.createElement('button')
  node.type = 'button'
  node.textContent = label
  node.setAttribute('data-react-grab-ignore-events', '')
  node.style.cssText = [
    'height:17px',
    'padding:0 4px',
    'border:0.5px solid #b3b3b3',
    'border-radius:4px',
    'background:#fff',
    'color:#000',
    'font:500 13px/1 sans-serif',
    'cursor:pointer',
    'pointer-events:auto',
    'white-space:nowrap'
  ].join(';')
  const stop = (event: Event): void => {
    event.preventDefault()
    event.stopPropagation()
  }
  node.addEventListener('pointerdown', stop)
  node.addEventListener('click', (event) => {
    stop(event)
    onClick()
  })
  return node
}

function attachSendControls(): void {
  document.querySelector(`[${TRAY}]`)?.remove()
  const pending = drafts()
  const idByText = new Map(pending.map((item) => [item.commentText.trim(), item.id]))
  for (const row of grabElements('[data-react-grab-comment-item]')) {
    const id = [...row.querySelectorAll('span')]
      .map((span) => idByText.get(span.textContent?.trim() ?? ''))
      .find((value) => value)
    const existing = row.querySelector('[data-note-send]')
    if (!id) {
      existing?.remove()
      continue
    }
    if (existing) {
      continue
    }
    const button = sendButton('Enviar', () => void sendDrafts([id]))
    button.setAttribute('data-note-send', id)
    row.append(button)
  }
  const copyAll = grabElements('[data-react-grab-comments-copy-all]')[0]
  const header = copyAll?.parentElement
  const existingAll = header?.querySelector('[data-note-send-all]')
  if (!header || pending.length === 0) {
    existingAll?.remove()
    return
  }
  const label = pending.length === 1 ? 'Enviar' : 'Enviar todas'
  if (existingAll instanceof HTMLButtonElement && existingAll.textContent === label) {
    return
  }
  existingAll?.remove()
  const button = sendButton(label, () => void sendDrafts(drafts().map((item) => item.id)))
  button.setAttribute('data-note-send-all', '')
  header.insertBefore(button, copyAll)
}

async function rememberAlreadyFiled(): Promise<void> {
  const paths = await cursorNotePaths()
  if (!paths) {
    return
  }
  const sent = readSentIds()
  for (const id of await readFiledIds(paths.inbox)) {
    sent.add(id)
  }
  for (const id of await readFiledIds(paths.sent)) {
    sent.add(id)
  }
  rememberSent(sent)
}

export function installReactGrabAgentNotes(): () => void {
  void rememberAlreadyFiled().finally(attachSendControls)
  const timer = window.setInterval(attachSendControls, 800)
  return () => {
    window.clearInterval(timer)
    document.querySelector(`[${TRAY}]`)?.remove()
  }
}
