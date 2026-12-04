import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { basename } from '@/lib/path'
import { editorTabFileAccess } from '@/lib/files/access/local-file-access'
import { readRuntimeFileBytes } from '@/runtime/files/reads/runtime-paged-file-read'
import { writeRuntimeFileBytes } from '@/runtime/files/mutations/runtime-file-bytes-write'
import type { RuntimeFileReadArgs } from '@/runtime/files/runtime-file-client-types'
import { getEditorFileReadContext } from '@/lib/editor/file-operations/editor-file-operation-owner'
import { useAppStore } from '@/store'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import { recordSelfWrite } from '../external-changes/editor-self-write-registry'
import { sha256Hex } from '../save/bytes/editor-bytes-documents'
import { EdesignSelectionComment } from './edesign-selection-comment'

const MAX_BYTES = 64 * 1024 * 1024
const CANVAS_URL = '/edesign/index.html?host=parent&control&webgl'

type HostMessage = {
  type?: string
  name?: string
  bytes?: ArrayBuffer | ArrayBufferView
  dirty?: boolean
  error?: string
  saveAs?: boolean
}

export function isFigcraftPath(filePath: string): boolean {
  return filePath.toLowerCase().endsWith('.figcraft')
}

export function figcraftCanvas(
  file: OpenFile,
  source: RuntimeFileReadArgs | undefined,
  onDirty: (dirty: boolean) => void
): React.JSX.Element | null {
  if (!isFigcraftPath(file.filePath)) {
    return null
  }
  return <EdesignCanvasHost key={file.id} file={file} source={source} onDirty={onDirty} />
}

function copyBytes(value: ArrayBuffer | ArrayBufferView): Uint8Array<ArrayBuffer> {
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value.slice(0))
  }
  const copy = new Uint8Array(value.byteLength)
  copy.set(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
  return copy
}

function isDocumentName(name: string): boolean {
  return /\.(figcraft|json)$/i.test(name)
}

function isBytePayload(value: unknown): value is ArrayBuffer | ArrayBufferView {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value)
}

function readHostMessage(value: unknown): HostMessage | null {
  if (typeof value !== 'object' || value === null || !('type' in value)) {
    return null
  }
  if (typeof value.type !== 'string') {
    return null
  }
  const message: HostMessage = { type: value.type }
  if ('name' in value && typeof value.name === 'string') {
    message.name = value.name
  }
  if ('dirty' in value && typeof value.dirty === 'boolean') {
    message.dirty = value.dirty
  }
  if ('error' in value && typeof value.error === 'string') {
    message.error = value.error
  }
  if ('saveAs' in value && typeof value.saveAs === 'boolean') {
    message.saveAs = value.saveAs
  }
  if ('bytes' in value && isBytePayload(value.bytes)) {
    message.bytes = value.bytes
  }
  return message
}

type FigcraftBridge = {
  execute: (command: string, params: Record<string, unknown>) => Promise<unknown>
}

function isFigcraftBridge(value: unknown): value is FigcraftBridge {
  return (
    typeof value === 'object' &&
    value !== null &&
    'execute' in value &&
    typeof value.execute === 'function'
  )
}

function readFigcraft(guest: Window | null): FigcraftBridge | null {
  if (guest === null || !('figcraft' in guest)) {
    return null
  }
  const bridge = guest.figcraft
  return isFigcraftBridge(bridge) ? bridge : null
}

/** The real E-Design canvas for one `.figcraft` file. Orca owns the bytes. */
export function EdesignCanvasHost({
  file,
  source,
  onDirty
}: {
  file: OpenFile
  source?: RuntimeFileReadArgs
  onDirty: (dirty: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [commentFrame, setCommentFrame] = useState<HTMLIFrameElement | null>(null)
  const takeFrame = useCallback((node: HTMLIFrameElement | null): void => {
    frameRef.current = node
    setCommentFrame(node)
  }, [])
  const baseline = useRef<string | null>(null)
  const sourceRef = useRef(source)
  const fileRef = useRef(file)
  const onDirtyRef = useRef(onDirty)
  const tRef = useRef(t)
  sourceRef.current = source
  fileRef.current = file
  onDirtyRef.current = onDirty
  tRef.current = t
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) {
      return
    }
    let cancelled = false
    const filePath = file.filePath
    const worktreeId = file.worktreeId
    const runtimeEnvironmentId = file.runtimeEnvironmentId

    const startBlank = async (): Promise<void> => {
      const guest = readFigcraft(frame.contentWindow)
      if (!guest) {
        setFailed(tRef.current('edesign.openFailed', "Couldn't open this file in E-Design."))
        return
      }
      try {
        await guest.execute('file.new', {})
      } catch {
        setFailed(tRef.current('edesign.openFailed', "Couldn't open this file in E-Design."))
      }
    }

    const openDocument = async (): Promise<void> => {
      const source = sourceRef.current
      if (!source) {
        await startBlank()
        return
      }
      const read = await readRuntimeFileBytes(source, MAX_BYTES)
      if (cancelled) {
        return
      }
      if (read.kind === 'too_large') {
        setFailed(tRef.current('edesign.tooLarge', 'This file is too large to open in E-Design.'))
        return
      }
      if (read.kind !== 'ok') {
        setFailed(tRef.current('edesign.openFailed', "Couldn't open this file in E-Design."))
        return
      }
      baseline.current = await sha256Hex(read.bytes)
      if (read.bytes.byteLength === 0) {
        await startBlank()
        return
      }
      const bytes = copyBytes(read.bytes)
      frame.contentWindow?.postMessage(
        { type: 'figcraft:open', name: basename(filePath), bytes: bytes.buffer },
        window.location.origin,
        [bytes.buffer]
      )
    }

    const saveDocument = async (message: HostMessage): Promise<void> => {
      const name = message.name ?? ''
      if (!isDocumentName(name) || !message.bytes) {
        return
      }
      const bytes = copyBytes(message.bytes)
      const expected = baseline.current
      const current = sourceRef.current
      const operation = current
        ? {
            target: current.target,
            worktreeId,
            worktreePath: null,
            connectionId: current.connectionId,
            expectedExternalSshTargetId: current.expectedExternalSshTargetId
          }
        : getEditorFileReadContext(useAppStore.getState(), fileRef.current, null)
      recordSelfWrite(filePath, undefined, runtimeEnvironmentId)
      const result = await writeRuntimeFileBytes(
        operation,
        filePath,
        bytes,
        editorTabFileAccess(useAppStore.getState(), fileRef.current),
        expected ? { expectedSha256: expected, allowMissing: true } : { allowMissing: true }
      )
      if (cancelled) {
        return
      }
      if (!result.ok) {
        setFailed(tRef.current('edesign.saveFailed', "Couldn't save this file."))
        onDirtyRef.current(true)
        return
      }
      baseline.current = await sha256Hex(bytes)
      setFailed(null)
    }

    const onMessage = (event: MessageEvent): void => {
      if (event.source !== frame.contentWindow) {
        return
      }
      const data = readHostMessage(event.data)
      if (!data?.type) {
        return
      }
      if (data.type === 'figcraft:ready') {
        void openDocument()
        return
      }
      if (data.type === 'figcraft:dirty') {
        onDirtyRef.current(data.dirty === true)
        return
      }
      if (data.type === 'figcraft:failed') {
        setFailed(
          data.error || tRef.current('edesign.openFailed', "Couldn't open this file in E-Design.")
        )
        return
      }
      if (data.type === 'figcraft:save') {
        void saveDocument(data)
      }
    }

    window.addEventListener('message', onMessage)
    return () => {
      cancelled = true
      window.removeEventListener('message', onMessage)
    }
  }, [file.filePath, file.runtimeEnvironmentId, file.worktreeId])

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {failed ? (
        <p className="border-b px-3 py-1.5 text-xs text-muted-foreground">{failed}</p>
      ) : null}
      <iframe
        ref={takeFrame}
        title={basename(file.filePath)}
        src={CANVAS_URL}
        className="min-h-0 w-full flex-1 border-0"
      />
      <EdesignSelectionComment frame={commentFrame} filePath={file.filePath} />
    </div>
  )
}
