// NeXus canvas: one thin bar with the screen sizes, the three ways of working on the mockup and its
// history. Every action is a bare icon with its tooltip.
import { Hand, History, MessageSquarePlus, MousePointer2, RotateCw, Undo2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { LienzoIconAction } from './LienzoIconAction'
import { LienzoShareControl } from './LienzoShareControl'
import { LIENZO_VIEWPORTS, type LienzoViewportId } from './lienzo-viewports'
import type { LienzoMode } from './use-lienzo-frame'

function Divider(): React.JSX.Element {
  return <span aria-hidden className="mx-1 h-4 w-px bg-border" />
}

export function LienzoToolbar({
  viewport,
  onViewport,
  mode,
  onMode,
  openNotes,
  canUndo,
  onUndo,
  mockupPath,
  onReload,
  versions,
  onSaveVersion,
  onRestoreVersion
}: {
  viewport: LienzoViewportId
  onViewport: (id: LienzoViewportId) => void
  mode: LienzoMode
  onMode: (mode: LienzoMode) => void
  openNotes: number
  canUndo: boolean
  onUndo: () => void
  mockupPath: string
  onReload: () => void
  versions: readonly string[]
  onSaveVersion: () => void
  onRestoreVersion: (name: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const modes: { id: LienzoMode; label: string; icon: React.ReactNode }[] = [
    { id: 'view', label: t('lienzo.mode.view', 'Use the page'), icon: <Hand className="size-4" /> },
    {
      id: 'edit',
      label: t('lienzo.mode.edit', 'Select and edit'),
      icon: <MousePointer2 className="size-4" />
    },
    {
      id: 'comment',
      label: t('lienzo.mode.comment', 'Pin a note'),
      icon: <MessageSquarePlus className="size-4" />
    }
  ]
  return (
    <div className="flex h-10 shrink-0 items-center gap-0.5 border-b border-border bg-card px-2">
      {LIENZO_VIEWPORTS.map((item) => {
        const Icon = item.icon
        return (
          <LienzoIconAction
            key={item.id}
            label={t(item.labelKey, item.label)}
            active={viewport === item.id}
            onClick={() => onViewport(item.id)}
          >
            <Icon className="size-4" />
          </LienzoIconAction>
        )
      })}
      <Divider />
      {modes.map((item) => (
        <span key={item.id} className="relative">
          <LienzoIconAction
            label={item.label}
            active={mode === item.id}
            onClick={() => onMode(item.id)}
          >
            {item.icon}
          </LienzoIconAction>
          {item.id === 'comment' && openNotes > 0 ? (
            <span className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-semibold text-black">
              {openNotes}
            </span>
          ) : null}
        </span>
      ))}
      <div className="flex-1" />
      <LienzoShareControl mockupPath={mockupPath} />
      <LienzoIconAction label={t('lienzo.undo', 'Undo')} onClick={onUndo} disabled={!canUndo}>
        <Undo2 className="size-4" />
      </LienzoIconAction>
      <LienzoIconAction label={t('lienzo.reload', 'Reload the page')} onClick={onReload}>
        <RotateCw className="size-4" />
      </LienzoIconAction>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t('lienzo.versions', 'Versions')}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <History className="size-4" />
              </button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>{t('lienzo.versions', 'Versions')}</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuItem onSelect={onSaveVersion}>
            {t('lienzo.saveVersion', 'Keep a copy of this version')}
          </DropdownMenuItem>
          {versions.length > 0 ? <DropdownMenuSeparator /> : null}
          {versions.map((name) => (
            <DropdownMenuItem key={name} onSelect={() => onRestoreVersion(name)}>
              {t('lienzo.restoreVersion', 'Go back to {{name}}', {
                name: name.replace(/\.html?$/i, '')
              })}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
