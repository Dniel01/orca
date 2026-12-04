import React from 'react'
import {
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import type { BotFolder } from '../../../../shared/bots/bot-folder'

const NO_FOLDERS: BotFolder[] = []

/** Puts this group conversation in a classifying folder, or in none. */
export function BotConversationFolderMenu({
  conversationId
}: {
  conversationId: string
}): React.JSX.Element {
  const t = useTranslate()
  const folders = useAppStore((s) => s.botFolders ?? NO_FOLDERS)
  const place = useAppStore((s) => s.placeBotConversation)
  const current = folders.find((folder) => folder.conversationIds.includes(conversationId))?.id
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>{t('bots.folders.placeIn', 'Put in a group')}</ContextMenuSubTrigger>
      <ContextMenuSubContent>
        <ContextMenuItem onSelect={() => place(conversationId, null)}>
          {t('bots.folders.none', 'In none')}
          {current === undefined ? ' ·' : ''}
        </ContextMenuItem>
        {folders.length === 0 ? (
          <ContextMenuItem disabled>
            {t('bots.folders.noFoldersYet', 'Create a group first')}
          </ContextMenuItem>
        ) : (
          folders.map((folder) => (
            <ContextMenuItem key={folder.id} onSelect={() => place(conversationId, folder.id)}>
              {folder.name}
              {folder.id === current ? ' ·' : ''}
            </ContextMenuItem>
          ))
        )}
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
