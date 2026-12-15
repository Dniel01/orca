import { describe, expect, it } from 'vitest'
import type { BotChatTreeChat } from './bot-chat-tree'
import { botSidebarClosedChats, botSidebarListedChats } from './bot-sidebar-chat-groups'

const chat = (chatId: string, over: Partial<BotChatTreeChat> = {}): BotChatTreeChat => ({
  chatId,
  title: chatId,
  origin: 'side',
  live: 'idle',
  lastActiveAt: 1,
  unread: false,
  closed: false,
  tab: true,
  running: [],
  runningTotal: 0,
  finished: [],
  finishedTotal: 0,
  failedTotal: 0,
  ...over
})

describe('botSidebarClosedChats', () => {
  it('holds every chat the list leaves out, newest first, and never one it shows', () => {
    const chats = [
      chat('home', { origin: 'home', tab: false }),
      chat('open'),
      chat('ended', { closed: true, lastActiveAt: 5 }),
      chat('tabless', { tab: false, lastActiveAt: 9 }),
      chat('old-home', { origin: 'home', closed: true, lastActiveAt: 2 }),
      chat('run', { tab: false, run: { automationId: 'a', runId: 'r' } })
    ]
    expect(botSidebarListedChats(chats).map((c) => c.chatId)).toEqual(['home', 'open'])
    expect(botSidebarClosedChats(chats).map((c) => c.chatId)).toEqual([
      'tabless',
      'ended',
      'old-home'
    ])
  })
})
