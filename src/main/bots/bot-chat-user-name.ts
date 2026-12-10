import { HOME_CHAT_TITLE } from '../../shared/bots/bot-chat-tree-model'
import { BOT_HOME_NAME } from '../../shared/bots/bot-home-of'

/** A name the user chose. The labels Orca gives a new Home Chat are not one. */
export function botChatUserName(
  record: { conversationName?: string; conversationNameSource?: 'user' },
  home: boolean
): string | null {
  const name = record.conversationName
  if (record.conversationNameSource !== 'user' || !name) {
    return null
  }
  if (home && (name === BOT_HOME_NAME || name === HOME_CHAT_TITLE)) {
    return null
  }
  return name
}
