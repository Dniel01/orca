// NeXus artifacts tree: parents and children like Notion pages, each with its kind, its ticket
// state, its tags and its open notes. Drag a row onto another to file it inside; the "+" adds a child.
import { useState } from 'react'
import { ChevronRight, MessageSquare, Plus } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { openArtifact } from './artifact-actions'
import type { ArtifactKind, ArtifactNode, ArtifactStatus } from './artifact-index'
import type { ArtifactRecord } from './load-workspace-artifacts'

type Translate = ReturnType<typeof useTranslate>

export const KIND_DOT: Record<ArtifactKind, string> = {
  plan: 'bg-sky-500',
  decision: 'bg-teal-500',
  ticket: 'bg-orange-500',
  group: 'bg-violet-500',
  review: 'bg-rose-500',
  mockup: 'bg-emerald-500',
  animated: 'bg-amber-500',
  file: 'bg-muted-foreground'
}

export function kindLabel(kind: ArtifactKind, t: Translate): string {
  switch (kind) {
    case 'plan':
      return t('artifacts.kind.plan', 'Plan')
    case 'decision':
      return t('artifacts.kind.decision', 'Decisions')
    case 'ticket':
      return t('artifacts.kind.ticket', 'Ticket')
    case 'group':
      return t('artifacts.kind.group', 'Group')
    case 'review':
      return t('artifacts.kind.review', 'Review')
    case 'mockup':
      return t('artifacts.kind.mockup', 'Mockup')
    case 'animated':
      return t('artifacts.kind.animated', 'Animated')
    case 'file':
      return t('artifacts.kind.file', 'File')
  }
}

function statusLabel(status: ArtifactStatus, t: Translate): string {
  switch (status) {
    case 'todo':
      return t('artifacts.status.todo', 'To do')
    case 'doing':
      return t('artifacts.status.doing', 'In progress')
    case 'done':
      return t('artifacts.status.done', 'Done')
  }
}

const STATUS_STYLE: Record<ArtifactStatus, string> = {
  todo: 'border-border text-muted-foreground',
  doing: 'border-sky-500/40 text-sky-600 dark:text-sky-400',
  done: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
}

export type ArtifactTreeActions = {
  onAddChild: (parent: ArtifactRecord) => void
  onMove: (artifact: ArtifactRecord, target: ArtifactRecord | null) => void
  dragged: ArtifactRecord | null
  setDragged: (artifact: ArtifactRecord | null) => void
}

export function ArtifactRow({
  node,
  depth,
  actions
}: {
  node: ArtifactNode<ArtifactRecord>
  depth: number
  actions: ArtifactTreeActions
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(true)
  const [over, setOver] = useState(false)
  const item = node.item
  const hasChildren = node.children.length > 0
  return (
    <li>
      <div
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move'
          actions.setDragged(item)
        }}
        onDragEnd={() => actions.setDragged(null)}
        onDragOver={(event) => {
          if (actions.dragged && actions.dragged.id !== item.id) {
            event.preventDefault()
            setOver(true)
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          if (actions.dragged && actions.dragged.id !== item.id) {
            actions.onMove(actions.dragged, item)
          }
        }}
        className={cn(
          'group/row flex items-start rounded-md',
          over && 'bg-sidebar-accent ring-1 ring-ring'
        )}
        style={{ paddingLeft: 4 + depth * 14 }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="mt-1.5 flex size-4 shrink-0 items-center justify-center text-muted-foreground"
            aria-expanded={open}
            aria-label={item.title}
            onClick={() => setOpen((value) => !value)}
          >
            <ChevronRight className={cn('size-3 transition-transform', open && 'rotate-90')} />
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <button
          type="button"
          className="flex min-w-0 flex-1 items-start gap-2 rounded-md py-1.5 pr-1 text-left hover:bg-sidebar-accent"
          onClick={() => openArtifact(item)}
        >
          <span
            aria-hidden="true"
            className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', KIND_DOT[item.kind])}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs text-foreground">{item.title}</span>
            <span className="flex min-w-0 items-center gap-1.5 text-2xs text-muted-foreground">
              <span className="shrink-0">{kindLabel(item.kind, t)}</span>
              {item.status ? (
                <span
                  className={cn(
                    'shrink-0 rounded border px-1 leading-4',
                    STATUS_STYLE[item.status]
                  )}
                >
                  {statusLabel(item.status, t)}
                </span>
              ) : null}
              {item.openNotes > 0 ? (
                <span className="flex shrink-0 items-center gap-0.5 text-amber-600 dark:text-amber-400">
                  <MessageSquare className="size-3" />
                  {item.openNotes}
                </span>
              ) : null}
              {item.tags.length > 0 ? (
                <span className="truncate">{item.tags.map((tag) => `#${tag}`).join(' ')}</span>
              ) : null}
            </span>
          </span>
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={t('artifacts.addChild', 'Add inside')}
              onClick={() => actions.onAddChild(item)}
              className="mt-1 mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 group-hover/row:opacity-100 hover:bg-sidebar-accent hover:text-foreground focus-visible:opacity-100"
            >
              <Plus className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{t('artifacts.addChild', 'Add inside')}</TooltipContent>
        </Tooltip>
      </div>
      {open && hasChildren ? (
        <ul>
          {node.children.map((child) => (
            <ArtifactRow key={child.item.id} node={child} depth={depth + 1} actions={actions} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}
