import { useState } from 'react'
import { Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store/index'
import { appStoreActions } from '@/store/actions'
import {
  addBookmarkNode,
  bookmarkChildren,
  findBookmarkByUrl,
  isBookmarkableUrl,
  moveBookmarkNode,
  removeBookmarkNode,
  renameBookmarkNode,
  type BrowserBookmarkNode
} from '../../../../../shared/browser/bookmarks/browser-bookmarks'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { bookmarkFolderOptions } from './browser-bookmark-folders'

// NeXus: the star in the address field, Chrome-style: one click saves the page to the bar and opens
// its name and folder for editing.

const BAR = '__bar__'

function BookmarkEditor({
  bookmark,
  onClose
}: {
  bookmark: Extract<BrowserBookmarkNode, { kind: 'bookmark' }>
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const nodes = useAppStore((s) => s.browserBookmarks)
  const [title, setTitle] = useState(bookmark.title)
  const [folder, setFolder] = useState(bookmark.parentId ?? BAR)
  const folders = bookmarkFolderOptions(nodes)
  const save = (): void => {
    const parentId = folder === BAR ? null : folder
    appStoreActions.updateBrowserBookmarks((current) => {
      let next = renameBookmarkNode(current, bookmark.id, title.trim() || bookmark.url)
      if (parentId !== bookmark.parentId) {
        next = moveBookmarkNode(
          next,
          bookmark.id,
          parentId,
          bookmarkChildren(next, parentId).length
        )
      }
      return next
    })
    onClose()
  }
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <p className="text-sm font-medium text-foreground">
        {t('browser.bookmarks.savedTitle', 'Bookmark saved')}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="browser-bookmark-name">{t('browser.bookmarks.name', 'Name')}</Label>
        <Input
          id="browser-bookmark-name"
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label>{t('browser.bookmarks.folder', 'Folder')}</Label>
        <Select value={folder} onValueChange={setFolder}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-popover backdrop-blur-none">
            <SelectItem value={BAR}>{t('browser.bookmarks.bar', 'Bookmarks bar')}</SelectItem>
            {folders.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                <span style={{ paddingLeft: option.depth * 12 }}>
                  {option.title || t('browser.bookmarks.untitledFolder', 'Untitled folder')}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            appStoreActions.updateBrowserBookmarks((current) =>
              removeBookmarkNode(current, bookmark.id)
            )
            onClose()
          }}
        >
          {t('browser.bookmarks.remove', 'Remove')}
        </Button>
        <Button type="submit" size="sm">
          {t('browser.bookmarks.done', 'Done')}
        </Button>
      </div>
    </form>
  )
}

export function BrowserBookmarkStarButton({
  url,
  title
}: {
  url: string
  title: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const bookmark = useAppStore((s) => findBookmarkByUrl(s.browserBookmarks, url))
  const [open, setOpen] = useState(false)
  if (!isBookmarkableUrl(url)) {
    return null
  }
  const label = bookmark
    ? t('browser.bookmarks.edit', 'Edit bookmark')
    : t('browser.bookmarks.add', 'Bookmark this page')
  return (
    <Popover
      open={open && bookmark !== null}
      onOpenChange={(next) => {
        if (next && !bookmark) {
          appStoreActions.updateBrowserBookmarks((current) =>
            addBookmarkNode(current, {
              id: createNonSecureContextUuid(),
              kind: 'bookmark',
              title: title || url,
              url,
              parentId: null
            })
          )
        }
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="muted-field-icon"
          size="icon-xs"
          aria-label={label}
          title={label}
        >
          <Star
            className={cn('size-3.5', bookmark ? 'fill-[#eab308] text-[#eab308]' : undefined)}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent tone="panel" align="end" className="w-72 p-3">
        {bookmark ? (
          <BookmarkEditor key={bookmark.id} bookmark={bookmark} onClose={() => setOpen(false)} />
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
