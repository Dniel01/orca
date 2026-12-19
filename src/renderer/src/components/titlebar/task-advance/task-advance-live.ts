import { useSyncExternalStore } from 'react'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { formatAgentTypeLabel } from '../../../../../shared/agent-status/presentation/agent-type-label'
import { DEFAULT_BOT_AVATAR_COLOR } from '../../../../../shared/bots/bot-avatar-color'
import type { Bot } from '../../../../../shared/bots/bot-record-schemas'
import type { NativeChatTask } from '../../../../../shared/native-chat/input/task-lists/native-chat-task-list'
import { parsePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import type { Worktree } from '../../../../../shared/worktree/types'
import { readBots, subscribeToBotChanges } from '@/lib/bot-catalog-snapshot'
import { useAppStore } from '@/store'
import { getWorktreeLookupIndex } from '@/store/github/refresh/worktree-refresh'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { selectTaskAdvance, type TaskAdvanceEntry, type TaskAdvanceModel } from './task-advance'

// Step lists arrive with the host status of every chat, including one that is not on screen.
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
