import type { PointerEvent } from 'react'
import { useFloatingProjectGroupHeaderDrag } from '@/components/sidebar/worktree-list/drag/use-floating-project-group-header-drag'
import {
  getProjectGroupHeaderDragBucketKey,
  ROOT_PROJECT_GROUP_HEADER_BUCKET,
  type ProjectGroupHeaderDragItem
} from '@/components/sidebar/worktree-list/drag/project-group-header-drop'
import { appStoreActions } from '@/store/actions'
import type { BotSidebarEntryDrag } from './BotSidebarEntry'

type ListedFolder = { id: string; botIds: readonly string[] }

// A lead is in its folder and in the Leads group, so a folder's rows take ids of their own.
const memberId = (folderId: string, botId: string): string => `${folderId}|${botId}`

/** Drags folders among themselves, and a folder's bots inside it; a drop saves that whole order. */
export function useBotFolderDrag(
  folders: readonly ListedFolder[],
  getScrollContainer: () => HTMLElement | null
): {
  dropIndicatorY: number | null
  folderDrag: (folderId: string, index: number) => BotSidebarEntryDrag
  memberDrag: (folderId: string, botId: string, index: number) => BotSidebarEntryDrag
} {
  const items = new Map<string, ProjectGroupHeaderDragItem>()
  const idsByBucket = new Map([
    [ROOT_PROJECT_GROUP_HEADER_BUCKET, folders.map((folder) => folder.id)]
  ])
  const folderByBucket = new Map<string, string>()
  for (const [index, folder] of folders.entries()) {
    items.set(folder.id, { parentGroupId: null, tabOrder: index })
    const bucket = getProjectGroupHeaderDragBucketKey({ parentGroupId: folder.id })
    folderByBucket.set(bucket, folder.id)
    idsByBucket.set(
      bucket,
      folder.botIds.map((botId) => memberId(folder.id, botId))
    )
    for (const [botIndex, botId] of folder.botIds.entries()) {
      items.set(memberId(folder.id, botId), { parentGroupId: folder.id, tabOrder: botIndex })
    }
  }
  const { state, onHandlePointerDown } = useFloatingProjectGroupHeaderDrag({
    sidebarProjectGroupHeaderIdsByBucket: idsByBucket,
    projectGroupById: items,
    onCommitProjectGroupTabOrder: () => {},
    onCommitBucketOrder: (bucket, ids) => {
      const folderId = folderByBucket.get(bucket)
      if (folderId === undefined) {
        appStoreActions.reorderBotFolders(ids)
        return
      }
      appStoreActions.reorderBotFolderBots(
        folderId,
        ids.map((id) => id.slice(memberId(folderId, '').length))
      )
    },
    getScrollContainer
  })
  const dragOf = (id: string, index: number, bucket?: string): BotSidebarEntryDrag => ({
    index,
    bucket,
    dragging: state.draggingGroupId === id,
    settling: state.draggingGroupId !== null,
    offset: state.previewOffsetsById?.get(id) ?? 0,
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      // A bot's row sits inside its folder's: only the bot moves.
      event.stopPropagation()
      onHandlePointerDown(event, id)
    }
  })
  return {
    dropIndicatorY: state.draggingGroupId === null ? null : state.dropIndicatorY,
    folderDrag: (folderId, index) => dragOf(folderId, index),
    memberDrag: (folderId, botId, index) =>
      dragOf(
        memberId(folderId, botId),
        index,
        getProjectGroupHeaderDragBucketKey({ parentGroupId: folderId })
      )
  }
}
