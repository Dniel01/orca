import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderInput,
  FolderPlus,
  Globe,
  Pencil,
  Trash2
} from 'lucide-react'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store/index'
import { appStoreActions } from '@/store/actions'
import {
  addBookmarkNode,
  bookmarkChildren,
  moveBookmarkNode,
  removeBookmarkNode,
  renameBookmarkNode,
  type BrowserBookmarkNode
} from '../../../../../shared/browser/bookmarks/browser-bookmarks'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { bookmarkFolderOptions } from './browser-bookmark-folders'

// NeXus: a simple bookmarks manager. Drag a row to reorder it; drop it just under an open folder to
// put it inside. Each row can also be renamed, moved to a folder or deleted.

type Row = { node: BrowserBookmarkNode; depth: number }

function visibleRows(nodes: readonly BrowserBookmarkNode[], expanded: ReadonlySet<string>): Row[] {
  const rows: Row[] = []
  const walk = (parentId: string | null, depth: number): void => {
    for (const node of bookmarkChildren(nodes, parentId)) {
      rows.push({ node, depth })
      if (node.kind === 'folder' && expanded.has(node.id)) {
        walk(node.id, depth + 1)
      }
    }
  }
  walk(null, 0)
  return rows
}

const update = appStoreActions.updateBrowserBookmarks

function ManagerRow({
  row,
  expanded,
  onToggle
}: {
  row: Row
  expanded: boolean
  onToggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const nodes = useAppStore((s) => s.browserBookmarks)
  const [renaming, setRenaming] = useState(false)
  const { node } = row
  const { setNodeRef, listeners, attributes, transform, transition, isDragging } = useSortable({
    id: node.id
  })
  const untitled = t('browser.bookmarks.untitledFolder', 'Untitled folder')
  const Chevron = expanded ? ChevronDown : ChevronRight
  const iconAction =
    'flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100'
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={{
        transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
        transition,
        paddingLeft: 8 + row.depth * 16
      }}
      className={cn(
        'group flex h-8 cursor-default items-center gap-1.5 rounded-md pr-1 text-[13px] hover:bg-accent/50',
        isDragging && 'relative z-10 bg-accent'
      )}
    >
      {node.kind === 'folder' ? (
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onToggle}
          aria-label={untitled}
          className="flex size-4 shrink-0 items-center justify-center text-muted-foreground"
        >
          <Chevron className="size-3.5" />
        </button>
      ) : (
        <span className="size-4 shrink-0" />
      )}
      {node.kind === 'folder' ? (
        <Folder className="size-3.5 shrink-0 text-muted-foreground" />
      ) : (
        <Globe className="size-3.5 shrink-0 text-muted-foreground" />
      )}
      {renaming ? (
        <Input
          autoFocus
          density="compact"
          defaultValue={node.title}
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            event.stopPropagation()
            if (event.key === 'Escape') {
              setRenaming(false)
            }
          }}
          onBlur={(event) => {
            const title = event.currentTarget.value.trim()
            update((current) => renameBookmarkNode(current, node.id, title))
            setRenaming(false)
          }}
          className="h-6 min-w-0 flex-1 text-[13px]"
        />
      ) : (
        <span
          className="flex min-w-0 flex-1 items-baseline gap-2"
          onDoubleClick={() => setRenaming(true)}
        >
          <span className="truncate text-foreground">
            {node.title || (node.kind === 'folder' ? untitled : node.url)}
          </span>
          {node.kind === 'bookmark' ? (
            <span className="truncate text-[11px] text-muted-foreground">{node.url}</span>
          ) : null}
        </span>
      )}
      <button
        type="button"
        title={t('browser.bookmarks.rename', 'Rename')}
        aria-label={t('browser.bookmarks.rename', 'Rename')}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => setRenaming(true)}
        className={iconAction}
      >
        <Pencil className="size-3.5" />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            title={t('browser.bookmarks.moveTo', 'Move to folder')}
            aria-label={t('browser.bookmarks.moveTo', 'Move to folder')}
            onPointerDown={(event) => event.stopPropagation()}
            className={iconAction}
          >
            <FolderInput className="size-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[50vh] overflow-y-auto scrollbar-sleek">
          <DropdownMenuItem
            onSelect={() =>
              update((current) =>
                moveBookmarkNode(current, node.id, null, bookmarkChildren(current, null).length)
              )
            }
          >
            {t('browser.bookmarks.bar', 'Bookmarks bar')}
          </DropdownMenuItem>
          {bookmarkFolderOptions(nodes, node.id).map((option) => (
            <DropdownMenuItem
              key={option.id}
              onSelect={() =>
                update((current) =>
                  moveBookmarkNode(
                    current,
                    node.id,
                    option.id,
                    bookmarkChildren(current, option.id).length
                  )
                )
              }
            >
              <span style={{ paddingLeft: option.depth * 12 }} className="truncate">
                {option.title || untitled}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <button
        type="button"
        title={t('browser.bookmarks.delete', 'Delete')}
        aria-label={t('browser.bookmarks.delete', 'Delete')}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => update((current) => removeBookmarkNode(current, node.id))}
        className={iconAction}
      >
        <Trash2 className="size-3.5" />
      </button>
    </div>
  )
}

export function BrowserBookmarksManagerDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const nodes = useAppStore((s) => s.browserBookmarks)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const rows = visibleRows(nodes, expanded)
  const toggle = (id: string): void =>
    setExpanded((current) => {
      const next = new Set(current)
      if (!next.delete(id)) {
        next.add(id)
      }
      return next
    })
  const onDragEnd = (event: DragEndEvent): void => {
    const activeId = String(event.active.id)
    const overId = event.over ? String(event.over.id) : null
    if (!overId || overId === activeId) {
      return
    }
    const from = rows.findIndex((row) => row.node.id === activeId)
    const to = rows.findIndex((row) => row.node.id === overId)
    const over = rows[to]?.node
    if (!over || from === -1) {
      return
    }
    const movingDown = from < to
    update((current) => {
      // An open folder's first slot sits right under its row.
      if (over.kind === 'folder' && expanded.has(over.id) && movingDown) {
        return moveBookmarkNode(current, activeId, over.id, 0)
      }
      const siblings = bookmarkChildren(current, over.parentId).filter((n) => n.id !== activeId)
      const at = siblings.findIndex((n) => n.id === over.id)
      return moveBookmarkNode(current, activeId, over.parentId, movingDown ? at + 1 : at)
    })
  }
  const addFolder = (): void =>
    update((current) =>
      addBookmarkNode(current, {
        id: createNonSecureContextUuid(),
        kind: 'folder',
        title: t('browser.bookmarks.newFolderName', 'New folder'),
        parentId: null
      })
    )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-8">
            <DialogTitle>{t('browser.bookmarks.managerTitle', 'Bookmarks')}</DialogTitle>
            <Button type="button" variant="ghost" size="xs" onClick={addFolder}>
              <FolderPlus className="size-3.5" />
              {t('browser.bookmarks.newFolder', 'New folder')}
            </Button>
          </div>
        </DialogHeader>
        <div className="max-h-[60vh] min-h-40 overflow-y-auto scrollbar-sleek">
          {rows.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">
              {t(
                'browser.bookmarks.managerEmpty',
                'No bookmarks yet. Use the star in the address bar.'
              )}
            </p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext
                items={rows.map((row) => row.node.id)}
                strategy={verticalListSortingStrategy}
              >
                {rows.map((row) => (
                  <ManagerRow
                    key={row.node.id}
                    row={row}
                    expanded={expanded.has(row.node.id)}
                    onToggle={() => toggle(row.node.id)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
