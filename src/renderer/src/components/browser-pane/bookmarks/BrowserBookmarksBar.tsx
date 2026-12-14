import { useState } from 'react'
import { Bookmark, ChevronDown, Folder, Globe, Settings2, Download } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { appStoreActions } from '@/store/actions'
import {
  bookmarkChildren,
  removeBookmarkNode,
  type BrowserBookmarkNode
} from '../../../../../shared/browser/bookmarks/browser-bookmarks'
import { BrowserDataImportDialog } from '../import/BrowserDataImportDialog'
import { BrowserBookmarksManagerDialog } from './BrowserBookmarksManagerDialog'

// NeXus: the bookmarks bar under the address row. Folders open as menus; the end menu manages and imports.

// Bookmarks plus what keeps him signed in: saved passwords and cookies.
const CHROME_IMPORT_DEFAULTS = { bookmarks: true, passwords: true, cookies: true } as const

export type BrowserBookmarkOpen = (url: string, title: string, inNewTab: boolean) => void

function FolderMenuItems({
  nodes,
  parentId,
  onOpen
}: {
  nodes: readonly BrowserBookmarkNode[]
  parentId: string
  onOpen: BrowserBookmarkOpen
}): React.JSX.Element {
  const t = useTranslate()
  const children = bookmarkChildren(nodes, parentId)
  if (children.length === 0) {
    return (
      <DropdownMenuLabel>{t('browser.bookmarks.emptyFolder', 'Empty folder')}</DropdownMenuLabel>
    )
  }
  return (
    <>
      {children.map((node) =>
        node.kind === 'folder' ? (
          <DropdownMenuSub key={node.id}>
            <DropdownMenuSubTrigger>
              <Folder className="size-3.5" />
              <span className="truncate">{node.title}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-[60vh] max-w-72 overflow-y-auto scrollbar-sleek">
              <FolderMenuItems nodes={nodes} parentId={node.id} onOpen={onOpen} />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : (
          <DropdownMenuItem
            key={node.id}
            title={node.url}
            onSelect={() => onOpen(node.url, node.title, false)}
          >
            <Globe className="size-3.5" />
            <span className="truncate">{node.title || node.url}</span>
          </DropdownMenuItem>
        )
      )}
    </>
  )
}

function BarItem({
  node,
  nodes,
  onOpen,
  onManage
}: {
  node: BrowserBookmarkNode
  nodes: readonly BrowserBookmarkNode[]
  onOpen: BrowserBookmarkOpen
  onManage: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const itemClass =
    'flex h-6 max-w-[160px] shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] text-muted-foreground hover:bg-accent/50 hover:text-foreground'
  const menu = (
    <ContextMenuContent>
      {node.kind === 'bookmark' ? (
        <ContextMenuItem onSelect={() => onOpen(node.url, node.title, true)}>
          {t('browser.bookmarks.openNewTab', 'Open in new tab')}
        </ContextMenuItem>
      ) : null}
      <ContextMenuItem onSelect={onManage}>
        {t('browser.bookmarks.manage', 'Manage bookmarks…')}
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        onSelect={() =>
          appStoreActions.updateBrowserBookmarks((current) => removeBookmarkNode(current, node.id))
        }
      >
        {t('browser.bookmarks.delete', 'Delete')}
      </ContextMenuItem>
    </ContextMenuContent>
  )
  if (node.kind === 'bookmark') {
    return (
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button
            type="button"
            title={node.url}
            className={itemClass}
            onClick={(event) => onOpen(node.url, node.title, event.metaKey || event.ctrlKey)}
            onAuxClick={(event) => {
              if (event.button === 1) {
                onOpen(node.url, node.title, true)
              }
            }}
          >
            <Globe className="size-3.5 shrink-0" />
            <span className="truncate">{node.title || node.url}</span>
          </button>
        </ContextMenuTrigger>
        {menu}
      </ContextMenu>
    )
  }
  return (
    <ContextMenu>
      <DropdownMenu>
        <ContextMenuTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button type="button" className={itemClass}>
              <Folder className="size-3.5 shrink-0" />
              <span className="truncate">
                {node.title || t('browser.bookmarks.untitledFolder', 'Untitled folder')}
              </span>
            </button>
          </DropdownMenuTrigger>
        </ContextMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-[60vh] max-w-72 overflow-y-auto scrollbar-sleek"
        >
          <FolderMenuItems nodes={nodes} parentId={node.id} onOpen={onOpen} />
        </DropdownMenuContent>
      </DropdownMenu>
      {menu}
    </ContextMenu>
  )
}

export function BrowserBookmarksBar({
  profileId,
  onOpen
}: {
  profileId: string
  onOpen: BrowserBookmarkOpen
}): React.JSX.Element {
  const t = useTranslate()
  const nodes = useAppStore((s) => s.browserBookmarks)
  const [managerOpen, setManagerOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const roots = bookmarkChildren(nodes, null)
  const openManager = (): void => setManagerOpen(true)
  const importLabel = t('browser.bookmarks.importChrome', 'Import from Chrome…')
  return (
    <div className="flex h-8 min-h-8 items-center gap-0.5 border-b border-border/60 px-1.5">
      <div className="scrollbar-none flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
        {roots.length === 0 ? (
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="flex h-6 items-center gap-1.5 rounded-md px-2 text-[12px] text-muted-foreground hover:bg-accent/50 hover:text-foreground"
          >
            <Download className="size-3.5" />
            {t(
              'browser.bookmarks.emptyBar',
              'Save pages with the star, or import your Chrome bookmarks'
            )}
          </button>
        ) : (
          roots.map((node) => (
            <BarItem
              key={node.id}
              node={node}
              nodes={nodes}
              onOpen={onOpen}
              onManage={openManager}
            />
          ))
        )}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t('browser.bookmarks.menu', 'Bookmarks')}
            title={t('browser.bookmarks.menu', 'Bookmarks')}
            className="flex h-6 shrink-0 items-center gap-0.5 rounded-md px-1.5 text-muted-foreground hover:bg-accent/50 hover:text-foreground"
          >
            <Bookmark className="size-3.5" />
            <ChevronDown className="size-3" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={openManager}>
            <Settings2 className="size-3.5" />
            {t('browser.bookmarks.manage', 'Manage bookmarks…')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setImportOpen(true)}>
            <Download className="size-3.5" />
            {importLabel}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <BrowserBookmarksManagerDialog open={managerOpen} onOpenChange={setManagerOpen} />
      <BrowserDataImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        profileId={profileId}
        destinationRoute={{ kind: 'local' }}
        initialCategories={CHROME_IMPORT_DEFAULTS}
      />
    </div>
  )
}
