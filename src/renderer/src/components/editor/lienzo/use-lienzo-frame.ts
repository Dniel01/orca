// NeXus canvas: builds the page a mockup shows and talks to it (mode, edits, pins, selection).
import { useCallback, useEffect, useRef, useState } from 'react'
import { dirname, joinPath } from '@/lib/path'
import { documentResourceAccess } from '@/lib/files/access/local-file-access'
import { lienzoPage, type LienzoAssetReader } from './lienzo-document'
import { LIENZO_PROPERTY_NAMES } from './lienzo-properties'
import type { LienzoSelection } from './LienzoPropertiesPanel'

const NO_EDITS = new Map()

export type LienzoMode = 'view' | 'edit' | 'comment'

/** A client's note is pinned by the CSS selector its link recorded, the owner's by element number. */
export type LienzoPin = { n: number; id: number; client: boolean; selector?: string }

export type LienzoFrameEvent =
  | { type: 'select'; selection: LienzoSelection }
  | { type: 'deselect' }
  | { type: 'text'; id: number; text: string }
  | { type: 'comment'; id: number; label: string }
  | { type: 'save' }
  | { type: 'undo' }

const TEXT_MIME: Record<string, string> = {
  css: 'text/css',
  js: 'text/javascript',
  svg: 'image/svg+xml',
  json: 'application/json'
}

export function lienzoAssetReader(mockupPath: string, connectionId?: string): LienzoAssetReader {
  return async (relativePath: string): Promise<string | null> => {
    const filePath = joinPath(dirname(mockupPath), decodeURI(relativePath))
    const file = await window.api.fs.readFile({
      filePath,
      access: documentResourceAccess(mockupPath),
      ...(connectionId ? { connectionId } : {})
    })
    const extension = filePath.split('.').pop()?.toLowerCase() ?? ''
    if (file.isBinary) {
      return `data:${file.mimeType ?? 'application/octet-stream'};base64,${file.content}`
    }
    const mime = TEXT_MIME[extension] ?? 'text/plain'
    return `data:${mime};charset=utf-8,${encodeURIComponent(file.content)}`
  }
}

function readSelection(data: Record<string, unknown>): LienzoSelection | null {
  if (typeof data.id !== 'number') {
    return null
  }
  const record = (value: unknown): Record<string, string> =>
    typeof value === 'object' && value !== null
      ? Object.fromEntries(
          Object.entries(value).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string'
          )
        )
      : {}
  return {
    id: data.id,
    parentId: typeof data.parentId === 'number' ? data.parentId : null,
    label: typeof data.label === 'string' ? data.label : '',
    text: typeof data.text === 'string' ? data.text : null,
    values: record(data.values),
    inline: record(data.inline)
  }
}

export function useLienzoFrame({
  mockupPath,
  connectionId,
  source,
  mode,
  pins,
  onEvent
}: {
  mockupPath: string
  connectionId?: string
  source: string
  mode: LienzoMode
  pins: readonly LienzoPin[]
  onEvent: (event: LienzoFrameEvent) => void
}): {
  frameRef: React.RefObject<HTMLIFrameElement | null>
  page: string | null
  send: (message: Record<string, unknown>) => void
  reload: () => void
} {
  const frameRef = useRef<HTMLIFrameElement | null>(null)
  const [page, setPage] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const onEventRef = useRef(onEvent)
  onEventRef.current = onEvent
  const stateRef = useRef({ mode, pins })
  stateRef.current = { mode, pins }

  useEffect(() => {
    let cancelled = false
    void lienzoPage(source, NO_EDITS, lienzoAssetReader(mockupPath, connectionId)).then(
      (built) => {
        if (!cancelled) {
          setPage(built)
        }
      },
      () => {
        if (!cancelled) {
          setPage(source)
        }
      }
    )
    return () => {
      cancelled = true
    }
  }, [source, mockupPath, connectionId, nonce])

  const send = useCallback((message: Record<string, unknown>): void => {
    frameRef.current?.contentWindow?.postMessage({ ...message, source: 'nx-lienzo-host' }, '*')
  }, [])

  const sync = useCallback((): void => {
    send({ type: 'props', props: LIENZO_PROPERTY_NAMES })
    send({ type: 'mode', mode: stateRef.current.mode === 'view' ? 'off' : stateRef.current.mode })
    send({ type: 'pins', pins: stateRef.current.pins })
  }, [send])

  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      if (event.source !== frameRef.current?.contentWindow) {
        return
      }
      const data: unknown = event.data
      if (typeof data !== 'object' || data === null || !('source' in data)) {
        return
      }
      const message = data as Record<string, unknown>
      if (message.source !== 'nx-lienzo') {
        return
      }
      if (message.type === 'ready') {
        sync()
      } else if (message.type === 'select') {
        const selection = readSelection(message)
        if (selection) {
          onEventRef.current({ type: 'select', selection })
        }
      } else if (message.type === 'deselect') {
        onEventRef.current({ type: 'deselect' })
      } else if (message.type === 'text' && typeof message.id === 'number') {
        onEventRef.current({ type: 'text', id: message.id, text: String(message.text ?? '') })
      } else if (message.type === 'save' || message.type === 'undo') {
        onEventRef.current({ type: message.type })
      } else if (message.type === 'comment' && typeof message.id === 'number') {
        onEventRef.current({ type: 'comment', id: message.id, label: String(message.label ?? '') })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [sync])

  useEffect(() => {
    send({ type: 'mode', mode: mode === 'view' ? 'off' : mode })
  }, [mode, send])

  useEffect(() => {
    send({ type: 'pins', pins })
  }, [pins, send])

  return { frameRef, page, send, reload: () => setNonce((value) => value + 1) }
}
