// NeXus: a piece of the project's own mockup shown live in a reply (`::orca-mockup{…}`). It is the
// mockup file itself, with its styles and behavior, never a redrawn copy, so what the owner
// approves here is exactly what the canvas and the build hold.
import { useEffect, useRef, useState } from 'react'
import { PenLine, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { joinPath } from '@/lib/path'
import { getConnectionIdForFile } from '@/lib/workspace/ownership/connection-context'
import { useAppStore } from '@/store/index'
import { lienzoPreviewPage } from '@/components/editor/lienzo/lienzo-document'
import { lienzoPieceScript } from '@/components/editor/lienzo/lienzo-piece-script'
import { lienzoAssetReader } from '@/components/editor/lienzo/use-lienzo-frame'
import type { NativeChatVisualOwner } from './native-chat-visual-owner'
import { NativeChatVisualUnavailable } from './NativeChatInlineVisual'

type Piece = { x: number; y: number; width: number; height: number }

const DEFAULT_WIDTH = 1280
const VIEWPORT_HEIGHT = 900

function ToolbarAction({
  label,
  onClick,
  children
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="outline" size="icon-xs" aria-label={label} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function NativeChatMockupPiece({
  owner,
  file,
  select,
  title,
  width
}: {
  owner: NativeChatVisualOwner
  file: string
  select: string | null
  title: string | null
  width: number | null
}): React.JSX.Element {
  const t = useTranslate()
  const root = useAppStore((state) => state.getKnownWorktreeById(owner.worktreeId)?.path ?? null)
  const [page, setPage] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [piece, setPiece] = useState<Piece | null>(null)
  const [room, setRoom] = useState(0)
  const [nonce, setNonce] = useState(0)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const frameRef = useRef<HTMLIFrameElement | null>(null)
  const filePath = root ? joinPath(root, file) : null
  const pageWidth = width ?? DEFAULT_WIDTH

  useEffect(() => {
    if (!filePath || owner.target.kind !== 'local') {
      return
    }
    let cancelled = false
    const connectionId = getConnectionIdForFile(owner.worktreeId, filePath) ?? undefined
    void (async () => {
      try {
        const source = await window.api.fs.readFile({
          filePath,
          ...(connectionId ? { connectionId } : {})
        })
        if (source.isBinary) {
          throw new Error('binary')
        }
        const built = await lienzoPreviewPage(
          source.content,
          lienzoAssetReader(filePath, connectionId),
          lienzoPieceScript(select)
        )
        if (!cancelled) {
          setPiece(null)
          setPage(built)
        }
      } catch {
        if (!cancelled) {
          setFailed(true)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [filePath, owner.target.kind, owner.worktreeId, select, nonce])

  useEffect(() => {
    const element = boxRef.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => setRoom(entry?.contentRect.width ?? 0))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      const data: unknown = event.data
      if (
        event.source !== frameRef.current?.contentWindow ||
        typeof data !== 'object' ||
        data === null ||
        !('source' in data) ||
        data.source !== 'nx-piece'
      ) {
        return
      }
      const message = data as Record<string, unknown>
      if (message.type === 'missing') {
        setFailed(true)
      } else if (message.type === 'piece') {
        const read = (key: string): number =>
          typeof message[key] === 'number' ? (message[key] as number) : 0
        setPiece({ x: read('x'), y: read('y'), width: read('width'), height: read('height') })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  if (failed || owner.target.kind !== 'local') {
    return <NativeChatVisualUnavailable />
  }
  const shown = piece ?? { x: 0, y: 0, width: pageWidth, height: 240 }
  const scale = room > 0 ? Math.min(1, room / Math.max(1, shown.width)) : 1
  const openLabel = t('lienzo.openOnCanvas', 'Open on the canvas')

  return (
    <div ref={boxRef} className="group/visual my-3 last:mb-0">
      <div className="flex items-center gap-1 pb-1">
        <span className="min-w-0 flex-1 truncate text-xs text-chat-foreground-faint">
          {title ?? file}
        </span>
        <ToolbarAction
          label={t('lienzo.reload', 'Reload the page')}
          onClick={() => setNonce((value) => value + 1)}
        >
          <RotateCw />
        </ToolbarAction>
        <ToolbarAction
          label={openLabel}
          onClick={() => {
            if (filePath) {
              const state = useAppStore.getState()
              state.openFile(
                {
                  filePath,
                  relativePath: file,
                  worktreeId: owner.worktreeId,
                  language: 'html',
                  mode: 'edit'
                },
                {
                  preview: false,
                  focusEditor: true,
                  placementWorkspaceId: state.activeWorktreeId ?? owner.worktreeId
                }
              )
            }
          }}
        >
          <PenLine />
        </ToolbarAction>
      </div>
      <div
        className="relative overflow-hidden rounded-md border border-border"
        style={{ width: shown.width * scale, height: shown.height * scale, opacity: piece ? 1 : 0 }}
      >
        {page === null ? null : (
          <iframe
            ref={frameRef}
            title={title ?? file}
            srcDoc={page}
            // Never allow-same-origin: the mockup must not reach the app.
            sandbox="allow-scripts allow-forms"
            className="absolute top-0 left-0 origin-top-left border-0"
            style={{
              width: pageWidth,
              height: VIEWPORT_HEIGHT,
              transform: `scale(${scale}) translate(${-shown.x}px, ${-shown.y}px)`
            }}
          />
        )}
      </div>
    </div>
  )
}
