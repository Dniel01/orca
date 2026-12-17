import {
  getProjectGroupHeaderIdsAfterSidebarDrop,
  getProjectGroupTabOrderUpdatesForSidebarDrop,
  type ProjectGroupHeaderDragItem
} from './project-group-header-drop'
import type { ProjectGroupHeaderDragSession } from './project-group-header-drag-contract'
import type { RootProjectHeaderDrag } from './root-project-header-drop'

export function commitProjectGroupHeaderDragDrop(
  args: RootProjectHeaderDrag & {
    session: ProjectGroupHeaderDragSession
    sidebarDropIndex: number
    projectGroupById: ReadonlyMap<string, ProjectGroupHeaderDragItem>
    onCommitProjectGroupTabOrder: (groupId: string, tabOrder: number) => void
    onCommitBucketOrder?: (bucketKey: string, ids: string[]) => void
  }
): void {
  if (args.session.rootProjectHeaderKeys) {
    args.onCommitRootProjectOrder?.(
      args.session.rootProjectHeaderKeys,
      `group:${args.session.groupId}`,
      args.sidebarDropIndex
    )
    return
  }
  if (args.onCommitBucketOrder) {
    const ids = getProjectGroupHeaderIdsAfterSidebarDrop({
      sidebarProjectGroupHeaderIds: args.session.sidebarProjectGroupHeaderIds,
      draggedGroupId: args.session.groupId,
      sidebarDropIndex: args.sidebarDropIndex
    })
    if (ids) {
      args.onCommitBucketOrder(args.session.bucketKey, ids)
    }
    return
  }
  const updates = getProjectGroupTabOrderUpdatesForSidebarDrop({
    sidebarProjectGroupHeaderIds: args.session.sidebarProjectGroupHeaderIds,
    draggedGroupId: args.session.groupId,
    sidebarDropIndex: args.sidebarDropIndex,
    projectGroupById: args.projectGroupById
  })
  for (const update of updates) {
    args.onCommitProjectGroupTabOrder(update.groupId, update.tabOrder)
  }
}
