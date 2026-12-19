import { useEffect, useSyncExternalStore } from 'react'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { formatAgentTypeLabel } from '../../../../../shared/agent-status/presentation/agent-type-label'
import { DEFAULT_BOT_AVATAR_COLOR } from '../../../../../shared/bots/bot-avatar-color'
import type { Bot } from '../../../../../shared/bots/bot-record-schemas'
import type { NativeChatTask } from '../../../../../shared/native-chat/input/task-lists/native-chat-task-list'
import type { NativeChatMessage } from '../../../../../shared/native-chat/native-chat-types'
import { pairToolBlocks } from '../../../../../shared/native-chat/tools/native-chat-tool-pairs'
import { parsePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import type { Worktree } from '../../../../../shared/worktree/types'
import { readBots, subscribeToBotChanges } from '@/lib/bot-catalog-snapshot'
import { useAppStore } from '@/store'
import { getWorktreeLookupIndex } from '@/store/github/refresh/worktree-refresh'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import {
  lastTodoWriteTasks,
  selectTaskAdvance,
  type TaskAdvanceCall,
  type TaskAdvanceEntry,
  type TaskAdvanceModel
} from './task-advance'

// shortcut: lists update while that chat's transcript is mounted, and stay after it unmounts.
// A working pane whose chat is not open shows "trabajando" until its transcript mounts.
const lists = new Map<string, readonly NativeChatTask[] | null>()
const listListeners = new Set<() => void>()

function sameTasks(
  prev: readonly NativeChatTask[] | null | undefined,
  next: readonly NativeChatTask[] | null
): boolean {
  if (prev === next) {
    return true
  }
  if (!prev || !next || prev.length !== next.length) {
    return false
  }
  return prev.every((task, index) => {
    const other = next[index]!
    return (
      task.content === other.content &&
      task.status === other.status &&
      task.activeForm === other.activeForm
    )
  })
}

export function publishTaskAdvanceList(
  paneKey: string,
  tasks: readonly NativeChatTask[] | null
): void {
  if (!paneKey || sameTasks(lists.get(paneKey), tasks)) {
    return
  }
  lists.set(paneKey, tasks)
  for (const listener of listListeners) {
    listener()
  }
}

function subscribeTaskAdvanceLists(listener: () => void): () => void {
  listListeners.add(listener)
  return () => listListeners.delete(listener)
}

function callsFromJournal(items: readonly AgentJournalRenderItem[]): TaskAdvanceCall[] {
  const ordered = items
    .slice()
    .sort((a, b) => a.sequence - b.sequence || (a.sequenceIndex ?? 0) - (b.sequenceIndex ?? 0))
  const calls: TaskAdvanceCall[] = []
  for (const item of ordered) {
    if (item.parentAgentId) {
      continue
    }
    const body = item.body
    if (body.kind !== 'tool-call') {
      continue
    }
    calls.push({
      name: body.name,
      input: body.input,
      state: body.state,
      failed: body.state === 'failed'
    })
  }
  return calls
}

function callsFromMessages(messages: readonly NativeChatMessage[]): TaskAdvanceCall[] {
  const calls: TaskAdvanceCall[] = []
  for (const message of messages) {
    if (message.role !== 'assistant') {
      continue
    }
    for (const pair of pairToolBlocks(message.blocks)) {
      const call = pair.call
      if (!call) {
        continue
      }
      calls.push({
        name: call.name,
        input: call.input,
        state: call.state,
        failed: call.state === 'failed' || pair.result?.isError === true
      })
    }
  }
  return calls
}

export function todoTasksFromTranscript(
  journalItems: readonly AgentJournalRenderItem[] | undefined,
  messages: readonly NativeChatMessage[]
): readonly NativeChatTask[] | null {
  // Journal rows carry the full tool input. A terminal chat has none, so its messages are the list.
  if (journalItems && journalItems.length > 0) {
    return lastTodoWriteTasks(callsFromJournal(journalItems))
  }
  return lastTodoWriteTasks(callsFromMessages(messages))
}

/** Publish the main conversation's latest todowrite. Do not call this for a subagent sheet. */
export function usePublishTaskAdvance(
  paneKey: string,
  journalItems: readonly AgentJournalRenderItem[] | undefined,
  messages: readonly NativeChatMessage[]
): void {
  useEffect(() => {
    publishTaskAdvanceList(paneKey, todoTasksFromTranscript(journalItems, messages))
  }, [paneKey, journalItems, messages])
}

function worktreeOf(
  index: ReturnType<typeof getWorktreeLookupIndex>,
  worktreeId: string | undefined
): Worktree | undefined {
  if (!worktreeId) {
    return undefined
  }
  const hit = index.byId.get(worktreeId)
  return hit?.unique ?? hit?.owners[0]
}

function botFor(
  bots: readonly Bot[],
  worktree: Worktree | undefined,
  agentType: string | undefined
): Bot | undefined {
  const ownerId = worktree?.botOwner?.released ? undefined : worktree?.botOwner?.botId
  if (ownerId) {
    const owned = bots.find((bot) => bot.id === ownerId)
    if (owned) {
      return owned
    }
  }
  if (!worktree) {
    return undefined
  }
  return (
    bots.find((bot) => bot.folderWorkspaceId === worktree.id && bot.agent === agentType) ??
    bots.find((bot) => bot.folderWorkspaceId === worktree.id)
  )
}

let cachedStamp = ''
let cachedModel: TaskAdvanceModel | null = null

function readTaskAdvanceSnapshot(): TaskAdvanceModel | null {
  const state = useAppStore.getState()
  const bots = readBots()
  const index = getWorktreeLookupIndex(state)
  const working: AgentStatusEntry[] = []
  for (const entry of state.agentStatusByPaneKey.values()) {
    if (entry.state === 'working') {
      working.push(entry)
    }
  }
  working.sort((a, b) => (a.paneKey < b.paneKey ? -1 : a.paneKey > b.paneKey ? 1 : 0))
  const parts: string[] = []
  const entries: TaskAdvanceEntry[] = []
  const names = new Map<string, string>()
  const labels = new Map<string, string>()
  const colors = new Map<string, string>()
  for (const entry of working) {
    const worktree = worktreeOf(index, entry.worktreeId)
    const bot = botFor(bots, worktree, entry.agentType)
    const displayName = worktree?.displayName?.trim() || ''
    if (entry.worktreeId && displayName) {
      names.set(entry.worktreeId, displayName)
    }
    if (bot) {
      labels.set(entry.paneKey, bot.name)
      colors.set(entry.paneKey, bot.avatarColor || DEFAULT_BOT_AVATAR_COLOR)
    } else {
      labels.set(entry.paneKey, formatAgentTypeLabel(entry.agentType))
    }
    const steps = lists.get(entry.paneKey)
    parts.push(
      entry.paneKey,
      entry.worktreeId ?? '',
      entry.tabId ?? '',
      entry.agentType ?? '',
      entry.prompt,
      entry.terminalTitle ?? '',
      entry.orchestration?.taskTitle ?? '',
      entry.orchestration?.displayName ?? '',
      displayName,
      bot?.id ?? '',
      bot?.name ?? '',
      bot?.avatarColor ?? '',
      steps === undefined ? '-' : steps === null ? '0' : JSON.stringify(steps)
    )
    entries.push({
      paneKey: entry.paneKey,
      worktreeId: entry.worktreeId,
      tabId: entry.tabId || parsePaneKey(entry.paneKey)?.tabId,
      state: entry.state,
      prompt: entry.prompt,
      terminalTitle: entry.terminalTitle,
      taskTitle: entry.orchestration?.taskTitle,
      threadName: entry.orchestration?.displayName
    })
  }
  const stamp = parts.join('\u0000')
  if (stamp === cachedStamp) {
    return cachedModel
  }
  cachedStamp = stamp
  cachedModel = selectTaskAdvance({ entries, names, lists, labels, colors })
  return cachedModel
}

function subscribeTaskAdvance(listener: () => void): () => void {
  const unsubStore = subscribeAppStoreKeys(
    ['agentStatusEpoch', 'worktreesByRepo', 'repos'],
    listener
  )
  const unsubLists = subscribeTaskAdvanceLists(listener)
  const unsubBots = subscribeToBotChanges(listener)
  return () => {
    unsubStore()
    unsubLists()
    unsubBots()
  }
}

export function useTaskAdvanceModel(): TaskAdvanceModel | null {
  return useSyncExternalStore(
    subscribeTaskAdvance,
    readTaskAdvanceSnapshot,
    readTaskAdvanceSnapshot
  )
}
