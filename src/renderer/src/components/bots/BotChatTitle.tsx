import { useState } from 'react'
import { WorktreeTitleInlineRename } from '@/components/sidebar/workspace-card/identity/WorktreeTitleInlineRename'
import { botChatCanRename, renameBotChat } from '@/lib/bot-chat-rename'
import type { Bot } from '../../../../shared/bot-types'
import type { BotChatTreeChat } from '../../../../shared/bots/bot-chat-tree'

/** The chat's name. A double-click, or `beginEditing` from its menu, turns it into a field. */
export function BotChatTitle({
  bot,
  chat,
  title,
  className,
  showUnreadEmphasis = false,
  beginEditing = false,
  onBeginEditingConsumed,
  onEditingChange
}: {
  bot: Bot
  chat: BotChatTreeChat
  title: string
  className?: string
  showUnreadEmphasis?: boolean
  beginEditing?: boolean
  onBeginEditingConsumed?: () => void
  onEditingChange?: (editing: boolean) => void
}): React.JSX.Element {
  if (!botChatCanRename(chat)) {
    return <span className={className}>{title}</span>
  }
  return (
    <WorktreeTitleInlineRename
      displayName={title}
      className={className}
      editingClassName="relative z-10 flex-1"
      showUnreadEmphasis={showUnreadEmphasis}
      beginEditing={beginEditing}
      onBeginEditingConsumed={onBeginEditingConsumed}
      onEditingChange={onEditingChange}
      onRename={(name) => renameBotChat(bot, chat.chatId, name)}
    />
  )
}

/** The menu asked to rename; the title consumes the request once its field is open. */
export function useBotChatRenameRequest(): {
  requested: boolean
  request: () => void
  consume: () => void
} {
  const [requested, setRequested] = useState(false)
  return {
    requested,
    request: () => setRequested(true),
    consume: () => setRequested(false)
  }
}
