import { normalizeAgentSessionConversationName } from '../../../shared/agent-session/conversation-naming/agent-session-conversation-name'
import type { BotChatTreeChat } from '../../../shared/bots/bot-chat-tree'
import { translate } from '@/i18n/i18n'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import { callBotRpc, type BotOnHost } from './bot-hosts'

/** A listed chat with a session of its own. A terminal run and a Home that has not started have none. */
export function botChatCanRename(chat: Pick<BotChatTreeChat, 'chatId' | 'run'>): boolean {
  return !chat.run && chat.chatId !== ''
}

/** Saves the name on the host that owns the chat. The list reads it back on the next notice. */
export async function renameBotChat(
  bot: BotOnHost,
  sessionId: string,
  name: string
): Promise<void> {
  const normalized = normalizeAgentSessionConversationName(name)
  if (!normalized) {
    throw new Error(translate('components.tab.bar.chatRename.empty', "A chat name can't be empty"))
  }
  try {
    await callBotRpc(bot, 'agentSession.rename', { sessionId, name: normalized })
  } catch (error) {
    throw new Error(botErrorMessage(error), { cause: error })
  }
}
