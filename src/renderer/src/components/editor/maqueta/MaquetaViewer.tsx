import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Maximize2,
  MessageSquare,
  Minimize2,
  Monitor,
  Scan,
  Send,
  Tablet
} from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import { getEditorFileReadContext } from '@/lib/editor/file-operations/editor-file-operation-owner'
import { editorTabFileAccess } from '@/lib/files/access/local-file-access'
import { readRuntimeDirectory } from '@/runtime/files/reads/runtime-directory-read'
import {
  maquetaVersionNumbers,
  parseMaquetaPath
} from '../../../../../shared/file-preview/maqueta-path'
import { MaquetaFrame } from './maqueta-frame'
import { MaquetaClientNotes } from './MaquetaClientNotes'
import { MaquetaShareDialog } from './MaquetaShareDialog'
import { maquetaSharingConfigured } from './maqueta-share-client'

type Viewport = 'fit' | 'desktop' | 'tablet-portrait' | 'tablet-landscape'

// The owner checks every screen at these sizes before it ships.
const VIEWPORT_SIZES: Record<Exclude<Viewport, 'fit'>, { width: number; height: number }> = {
  desktop: { width: 1440, height: 900 },
  'tablet-portrait': { width: 834, height: 1210 },
  'tablet-landscape': { width: 1210, height: 834 }
}

const STAGE_GUTTER = 24

function useStageSize(): [
  React.RefObject<HTMLDivElement | null>,
  { width: number; height: number }
] {
  const ref = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, size]
}

function useMaquetaVersions(file: OpenFile, folder: string): number[] {
  const [versions, setVersions] = useState<number[]>([])
  useEffect(() => {
    let cancelled = false
    const state = useAppStore.getState()
    readRuntimeDirectory(getEditorFileReadContext(state, file, null), folder, {
      access: editorTabFileAccess(state, file)
    })
      .then((entries) => {
        if (!cancelled) {
          setVersions(maquetaVersionNumbers(entries.map((entry) => entry.name)))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVersions([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [file, folder])
  return versions
}

function openSibling(file: OpenFile, folder: string, name: string): void {
  const separator = file.filePath.includes('\\') && !file.filePath.includes('/') ? '\\' : '/'
  const relativeFolder = file.relativePath.slice(0, file.relativePath.lastIndexOf('/'))
  const store = useAppStore.getState()
  store.openFile(
    {
      filePath: `${folder}${separator}${name}`,
      relativePath: relativeFolder ? `${relativeFolder}/${name}` : name,
      worktreeId: file.worktreeId,
      language: 'html',
      mode: 'edit'
    },
    { preview: false }
  )
}

function IconAction({
  label,
  active = false,
  onClick,
  children
}: {
  label: string
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          aria-pressed={active}
          onClick={onClick}
          className={active ? 'text-foreground bg-accent' : 'text-muted-foreground'}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

/** A NeXus mockup shown as a page at the owner's review sizes, with its saved revisions. */
export function MaquetaViewer({ file, html }: { file: OpenFile; html: string }): React.JSX.Element {
  const t = useTranslate()
  const maqueta = parseMaquetaPath(file.filePath)
  const folder = maqueta?.folder ?? ''
  const versions = useMaquetaVersions(file, folder)
  const [viewport, setViewport] = useState<Viewport>('fit')
  const [fullscreen, setFullscreen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const sharing = maquetaSharingConfigured()
  const [stageRef, stage] = useStageSize()

  useEffect(() => {
    if (!fullscreen) {
      return
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setFullscreen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen])

  const title = maqueta?.slug ?? file.relativePath
  const currentLabel = t('maqueta.current', 'Actual')
  const versionLabel = (version: number | null): string =>
    version === null
      ? currentLabel
      : t('maqueta.version', 'Versión {n}').replace('{n}', String(version))

  const device = viewport === 'fit' ? null : VIEWPORT_SIZES[viewport]
  const scale = device
    ? Math.min(
        1,
        Math.max(0.1, (stage.width - STAGE_GUTTER * 2) / device.width),
        Math.max(0.1, (stage.height - STAGE_GUTTER * 2) / device.height)
      )
    : 1

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-background'
          : 'flex h-full min-h-0 flex-col bg-background'
      }
    >
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-3">
        <span className="truncate text-sm font-medium text-foreground">{title}</span>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="xs" className="text-muted-foreground">
              {versionLabel(maqueta?.version ?? null)}
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" sideOffset={4}>
            {[null, ...versions].map((version) => (
              <DropdownMenuItem
                key={version ?? 'current'}
                onSelect={() =>
                  version !== (maqueta?.version ?? null) &&
                  openSibling(file, folder, version === null ? 'index.html' : `v${version}.html`)
                }
              >
                <Check
                  className={version === (maqueta?.version ?? null) ? 'opacity-100' : 'opacity-0'}
                />
                {versionLabel(version)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="ml-auto flex items-center gap-0.5">
          {device ? (
            <span className="mr-2 text-[11px] font-medium uppercase tracking-wide tabular-nums text-muted-foreground">
              {device.width} × {device.height}
            </span>
          ) : null}
          <IconAction
            label={t('maqueta.fit', 'Ajustar al panel')}
            active={viewport === 'fit'}
            onClick={() => setViewport('fit')}
          >
            <Scan />
          </IconAction>
          <IconAction
            label={t('maqueta.desktop', 'Ordenador · 1440 × 900')}
            active={viewport === 'desktop'}
            onClick={() => setViewport('desktop')}
          >
            <Monitor />
          </IconAction>
          <IconAction
            label={t('maqueta.tabletPortrait', 'iPad vertical · 834 × 1210')}
            active={viewport === 'tablet-portrait'}
            onClick={() => setViewport('tablet-portrait')}
          >
            <Tablet />
          </IconAction>
          <IconAction
            label={t('maqueta.tabletLandscape', 'iPad horizontal · 1210 × 834')}
            active={viewport === 'tablet-landscape'}
            onClick={() => setViewport('tablet-landscape')}
          >
            <Tablet className="rotate-90" />
          </IconAction>
          {sharing && maqueta ? (
            <>
              <IconAction
                label={t('maqueta.clientNotes', 'Notas de clientes')}
                active={notesOpen}
                onClick={() => setNotesOpen((value) => !value)}
              >
                <MessageSquare />
              </IconAction>
              <IconAction
                label={t('maqueta.share', 'Compartir por correo')}
                onClick={() => setShareOpen(true)}
              >
                <Send />
              </IconAction>
            </>
          ) : null}
          <IconAction
            label={
              fullscreen
                ? t('maqueta.exitFullscreen', 'Salir de pantalla completa')
                : t('maqueta.fullscreen', 'Pantalla completa')
            }
            onClick={() => setFullscreen((value) => !value)}
          >
            {fullscreen ? <Minimize2 /> : <Maximize2 />}
          </IconAction>
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <div ref={stageRef} className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-muted">
          {device ? (
            <div className="flex h-full w-full items-center justify-center">
              <div
                className="overflow-hidden rounded-md border border-border"
                style={{ width: device.width * scale, height: device.height * scale }}
              >
                <div
                  style={{
                    width: device.width,
                    height: device.height,
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left'
                  }}
                >
                  <MaquetaFrame
                    html={html}
                    title={title}
                    width={device.width}
                    height={device.height}
                  />
                </div>
              </div>
            </div>
          ) : (
            <MaquetaFrame html={html} title={title} width="100%" height="100%" />
          )}
        </div>
        {sharing && maqueta && notesOpen ? <MaquetaClientNotes slug={maqueta.slug} /> : null}
      </div>
      {sharing && maqueta ? (
        <MaquetaShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          slug={maqueta.slug}
          titulo={title}
          proyecto={null}
          html={html}
        />
      ) : null}
    </div>
  )
}
