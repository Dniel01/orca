// "Closed chats · N" at the end of a bot's chats in the sidebar: closing a chat's tab keeps the chat, and
// this is where it is opened again without knowing about the Chats tab.
import { useMemo, useState } from 'react'
import { ChevronDown, History } from 'lucide-react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../shared/bot-types'
import { CHAT_TREE_CAPS, type BotChatTreeChat } from '../../../../shared/bots/bot-chat-tree'
import { botChatTreeStepIsPartial } from '../../../../shared/bots/bot-chat-tree-view'
import { botSidebarClosedChats } from '../../../../shared/bots/bot-sidebar-chat-groups'
import { shownRowCount } from '../../../../shared/list-overflow'
import { BotChatStatusSlot, useBotChatLabel } from './BotChatOriginIcon'
import { BotChatPaging, BotChatRowEnd } from './BotChatRowControls'
import { BotChatContextMenu, BotChatMoreButton } from './BotChatRowMenu'
import { openWorkspaceChatRow } from './bot-session-open'

export function BotSidebarClosedChats({
  bot,
  chats,
  open,
  onToggle
}: {
  bot: Bot
  chats: readonly BotChatTreeChat[]
  open: boolean
  onToggle: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const closed = useMemo(() => botSidebarClosedChats(chats), [chats])
  const [steps, setSteps] = useState(0)
  if (closed.length === 0) {
    return null
  }
  const shown = closed.slice(0, shownRowCount(closed.length, (steps + 1) * CHAT_TREE_CAPS.step))
  const left = closed.length - shown.length
  return (
    <>
      <button
        type="button"
        data-bot-sidebar-closed-toggle=""
        aria-expanded={open}
        className="flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded-md pr-1 pl-1 text-left text-xs text-muted-foreground outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        onClick={onToggle}
      >
        <History className="size-3 shrink-0" />
        <span className="min-w-0 flex-1 truncate">
          {t('bots.chats.closedCount', 'Closed chats · {{total}}', { total: closed.length })}
        </span>
        <ChevronDown className={cn('size-3.5 shrink-0', !open && '-rotate-90')} />
      </button>
      {open ? (
        <>
          {shown.map((chat) => (
            <ClosedChatRow key={chat.chatId} bot={bot} chat={chat} />
          ))}
          <BotChatPaging
            more={
              left > 0
                ? [
                    {
                      label: botChatTreeStepIsPartial(left)
                        ? t('bots.chats.olderStep', 'Show 8 more · {{count}} older', {
                            count: left
                          })
                        : t('bots.chats.older', 'Show {{count}} older', { count: left }),
                      onClick: () => setSteps(steps + 1)
                    }
                  ]
                : []
            }
            onFewer={steps > 0 ? () => setSteps(0) : null}
            className="pr-2 pb-1 pl-1"
          />
        </>
      ) : null}
    </>
  )
}

function ClosedChatRow({ bot, chat }: { bot: Bot; chat: BotChatTreeChat }): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  // Every past Home shares one name, so what was last said tells them apart.
  const title =
    (chat.origin === 'home' ? chat.preview : undefined) ||
    chat.title ||
    t('bots.chats.untitled', 'New chat')
  const label = useBotChatLabel(chat, title)
  const time = chat.lastActiveAt > 0 ? formatUiShortTimeAgo(chat.lastActiveAt, intlLocale) : null
  const reopen = (): void => openWorkspaceChatRow(bot, chat)
  return (
    <BotChatContextMenu bot={bot} chat={chat} onOpen={reopen}>
      <div className="group/bot-chat relative flex h-6 min-w-0 items-center gap-1.5 rounded-md pr-0.5 pl-1 text-xs text-muted-foreground hover:bg-sidebar-accent">
        <button
          type="button"
          data-bot-sidebar-closed-chat={chat.chatId}
          aria-label={[label, time].filter(Boolean).join(' · ')}
          className="absolute inset-0 cursor-pointer rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          // A double-click opens once, and a held key does not open it again and again.
          onClick={(event) => {
            if (event.detail <= 1) {
              reopen()
            }
          }}
          onKeyDown={(event) => {
            if (event.repeat) {
              event.preventDefault()
            }
          }}
        />
        <BotChatStatusSlot chat={chat} />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <BotChatRowEnd
          text={time}
          fold={null}
          menu={<BotChatMoreButton bot={bot} chat={chat} onOpen={reopen} />}
          className="max-w-[60%]"
        />
      </div>
    </BotChatContextMenu>
  )
}
