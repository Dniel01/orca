import React, { useState } from 'react'
import { ChevronLeft, Trash2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  ContextMenu,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { callBotRpc } from '@/lib/bot-hosts'
import { toast } from 'sonner'
import { cn } from '@/lib/class-names'
import { WORKTREE_CARD_SURFACE_CLASS_NAME } from '@/components/sidebar/workspace-card/surface/worktree-card-surface'
import { WorktreeTitleInlineRename } from '@/components/sidebar/workspace-card/identity/WorktreeTitleInlineRename'
import { useTranslate } from '@/i18n/use-translate'
import { openBotGroup } from '@/lib/bot-group-catalog'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { botGroupShowsRoundtable } from '../../../../shared/bots/bot-sidebar-group-drill'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { BotGroupRoundtableButton } from './BotGroupRoundtableButton'
import { botErrorMessage } from './bot-presentation'
import { BotSidebarRowMenuContent } from './BotRowContextMenu'

/** Inside a group: back to the full list, the name, and Roundtable when the room has two members. */
export function BotGroupPlaceLine({
  group,
  home,
  isRoomActive,
  onBack,
  onOpenRoom,
  onManageMembers,
  onDelete
}: {
  group: BotGroup
  home: FolderWorkspace
  isRoomActive: boolean
  onBack: () => void
  onOpenRoom: () => void
  onManageMembers: () => void
  onDelete: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [renameRequested, setRenameRequested] = useState(false)
  const workspaceId = folderWorkspaceKey(home.id)
  const backLabel = t('bots.groups.back', 'All bots')
  const showRoundtable = botGroupShowsRoundtable(group.members.length)

  const openRoom = (): void => {
    void openBotGroup(group)
      .then(onOpenRoom)
      .catch((error: unknown) => toast.error(String(error)))
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-bot-group-place=""
          data-worktree-card-surface="true"
          data-worktree-card-active={isRoomActive ? 'primary' : undefined}
          className={cn(
            WORKTREE_CARD_SURFACE_CLASS_NAME,
            'group/bot-row flex items-center gap-1 pt-1.25 pb-1.25 pl-1.25',
            !isRoomActive && 'worktree-sidebar-card-hover'
          )}
        >
          <TooltipBack label={backLabel} onBack={onBack} />
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <WorktreeTitleInlineRename
              displayName={group.name}
              className="min-w-0 text-[13px] leading-5"
              editingClassName="flex-1"
              onEditingChange={() => {}}
              onRename={async (name) => {
                try {
                  await callBotRpc(group, 'bots.groups.update', {
                    groupId: group.id,
                    revision: group.revision,
                    name
                  })
                } catch (error) {
                  throw new Error(botErrorMessage(error))
                }
              }}
              beginEditing={renameRequested}
              onBeginEditingConsumed={() => setRenameRequested(false)}
            />
          </div>
          {showRoundtable ? <BotGroupRoundtableButton onOpen={openRoom} /> : null}
        </div>
      </ContextMenuTrigger>
      <BotSidebarRowMenuContent
        workspaceId={workspaceId}
        hostId={LOCAL_EXECUTION_HOST_ID}
        isUnread={home.isUnread}
        actionsDisabled={false}
        onRename={() => setRenameRequested(true)}
        menuItems={
          <ContextMenuItem onSelect={onManageMembers}>
            <Users className="size-3.5" />
            {t('bots.groups.manageMembersMenu', 'Manage members…')}
          </ContextMenuItem>
        }
        menuFooter={
          <>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 className="size-3.5" />
              {t('bots.groups.deleteGroupMenu', 'Delete group…')}
            </ContextMenuItem>
          </>
        }
      />
    </ContextMenu>
  )
}

function TooltipBack({ label, onBack }: { label: string; onBack: () => void }): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="shrink-0"
          aria-label={label}
          onClick={(event) => {
            event.stopPropagation()
            onBack()
          }}
        >
          <ChevronLeft className="size-3.5" strokeWidth={2.25} />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
