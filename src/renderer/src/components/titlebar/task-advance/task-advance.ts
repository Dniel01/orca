import {
  nativeChatTaskLabel,
  nativeChatTaskListTool,
  normalizeNativeChatTaskList,
  type NativeChatTask
} from '../../../../../shared/native-chat/input/task-lists/native-chat-task-list'

/** One live pane, already narrowed to the fields the title-bar percent needs. */
export type TaskAdvanceEntry = {
  paneKey: string
  worktreeId?: string
  tabId?: string
  state: string
  prompt: string
  terminalTitle?: string
  taskTitle?: string
  threadName?: string
}

export type TaskAdvanceCall = {
  name: string
  input: unknown
  state?: string
  failed?: boolean
}

export type TaskAdvanceTask = {
  paneKey: string
  worktreeId?: string
  tabId?: string
  name: string
  agentLabel: string
  /** Bot tile color when this pane is a bot; otherwise the row uses the theme dot. */
  color: string | null
  /** Null when this task has no step list. Never NaN. */
  percent: number | null
  hasSteps: boolean
  currentStep: string | null
  completed: number
  total: number
}

export type TaskAdvanceModel = {
  /** Mean of tasks that have steps, rounded. Null when none of them do. */
  percent: number | null
  runningCount: number
  tasks: TaskAdvanceTask[]
}

const NAME_LIMIT = 80

function clip(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (!flat) {
    return ''
  }
  return flat.length > NAME_LIMIT ? `${flat.slice(0, NAME_LIMIT - 1)}…` : flat
}

/** Newest successful todowrite. update_plan does not count. Empty steps are a real list of 0. */
export function lastTodoWriteTasks(
  calls: readonly TaskAdvanceCall[]
): readonly NativeChatTask[] | null {
  for (let index = calls.length - 1; index >= 0; index -= 1) {
    const call = calls[index]!
    if (call.failed || call.state === 'failed') {
      continue
    }
    if (nativeChatTaskListTool(call.name) !== 'todowrite') {
      continue
    }
    const list = normalizeNativeChatTaskList(call.name, call.input)
    if (!list) {
      continue
    }
    // A call that has started but has not sent steps yet must not wipe the previous list.
    if (call.state === 'running' && list.tasks.length === 0) {
      continue
    }
    return list.tasks
  }
  return null
}

function taskName(
  entry: TaskAdvanceEntry,
  worktreeName: string | undefined,
  shared: boolean
): string {
  const thread = clip(entry.taskTitle || entry.threadName || entry.terminalTitle || '')
  if (worktreeName && shared && thread && thread !== worktreeName) {
    return `${worktreeName} · ${thread}`
  }
  if (worktreeName) {
    return worktreeName
  }
  if (thread) {
    return thread
  }
  return clip(entry.prompt) || 'Tarea'
}

function stepProgress(steps: readonly NativeChatTask[] | null | undefined): {
  percent: number | null
  hasSteps: boolean
  currentStep: string | null
  completed: number
  total: number
} {
  if (!steps || steps.length === 0) {
    return { percent: null, hasSteps: false, currentStep: null, completed: 0, total: 0 }
  }
  let completed = 0
  let currentStep: string | null = null
  for (const step of steps) {
    if (step.status === 'completed') {
      completed += 1
    }
    if (currentStep === null && step.status === 'in_progress') {
      currentStep = nativeChatTaskLabel(step)
    }
  }
  return {
    percent: Math.round((completed / steps.length) * 100),
    hasSteps: true,
    currentStep,
    completed,
    total: steps.length
  }
}

/**
 * Working panes only. The pill percent is the rounded mean of the exact ratios of panes that
 * have a step list. A pane with no list, or with 0 steps, counts as en marcha and is left out
 * of that mean. Null when nothing is working.
 */
export function selectTaskAdvance(args: {
  entries: readonly TaskAdvanceEntry[]
  names: ReadonlyMap<string, string>
  lists: ReadonlyMap<string, readonly NativeChatTask[] | null>
  labels: ReadonlyMap<string, string>
  colors: ReadonlyMap<string, string>
}): TaskAdvanceModel | null {
  const working = args.entries.filter((entry) => entry.state === 'working')
  if (working.length === 0) {
    return null
  }
  const shares = new Map<string, number>()
  for (const entry of working) {
    if (!entry.worktreeId) {
      continue
    }
    shares.set(entry.worktreeId, (shares.get(entry.worktreeId) ?? 0) + 1)
  }
  const tasks: TaskAdvanceTask[] = []
  let ratioSum = 0
  let measured = 0
  for (const entry of working) {
    const steps = stepProgress(entry.paneKey ? args.lists.get(entry.paneKey) : null)
    if (steps.hasSteps) {
      ratioSum += steps.completed / steps.total
      measured += 1
    }
    const worktreeName = entry.worktreeId ? args.names.get(entry.worktreeId) : undefined
    const shareCount = entry.worktreeId ? (shares.get(entry.worktreeId) ?? 0) : 0
    tasks.push({
      paneKey: entry.paneKey,
      worktreeId: entry.worktreeId,
      tabId: entry.tabId,
      name: taskName(entry, worktreeName, shareCount > 1),
      agentLabel: args.labels.get(entry.paneKey) || 'Agent',
      color: args.colors.get(entry.paneKey) ?? null,
      percent: steps.percent,
      hasSteps: steps.hasSteps,
      currentStep: steps.currentStep,
      completed: steps.completed,
      total: steps.total
    })
  }
  tasks.sort((a, b) => a.name.localeCompare(b.name) || (a.paneKey < b.paneKey ? -1 : 1))
  return {
    percent: measured === 0 ? null : Math.round((ratioSum / measured) * 100),
    runningCount: tasks.length,
    tasks
  }
}
