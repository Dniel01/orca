import { HOME_CHAT_TITLE } from '../../shared/bots/bot-chat-tree-model'
import { BOT_CHAT_NAME } from './bot-home-chat-name'

/** A name the user chose. The labels Orca gives a new Home Chat are not one. */
export function botChatUserName(
  record: { conversationName?: string; conversationNameSource?: 'user' },
  home: boolean
): string | null {
  const name = record.conversationName
  if (record.conversationNameSource !== 'user' || !name) {
    return null
  }
  if (home && (name === BOT_CHAT_NAME || name === HOME_CHAT_TITLE)) {
    return null
  }
  return name
}
