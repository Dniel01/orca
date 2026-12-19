import {
  nativeChatTaskListTool,
  normalizeNativeChatTaskList,
  type NativeChatTask
} from './native-chat-task-list'

/** One tool call the title-bar percent can read, already narrowed to the fields it uses. */
export type TodoWriteCall = {
  name: string
  input: unknown
  state?: string
  failed?: boolean
}

/**
 * A journal row reduced to those fields. `root: false` is a subagent and does not count.
 * Rows may arrive in any order.
 */
export type JournalTodoRecord = TodoWriteCall & {
  sequence: number
  sequenceIndex?: number
  root?: boolean
}

/**
 * The step list this todowrite contributes, or undefined when the call must be skipped.
 * A finished call with no steps is a real empty list. A call that has started but has not
 * sent steps yet must not wipe the previous list. update_plan does not count.
 */
export function acceptedTodoWriteTasks(call: TodoWriteCall): readonly NativeChatTask[] | undefined {
  if (call.failed || call.state === 'failed') {
    return undefined
  }
  if (nativeChatTaskListTool(call.name) !== 'todowrite') {
    return undefined
  }
  const list = normalizeNativeChatTaskList(call.name, call.input)
  if (!list) {
    return undefined
  }
  if (call.state === 'running' && list.tasks.length === 0) {
    return undefined
  }
  return list.tasks
}

/** Newest successful todowrite. Empty steps are a real list of 0. Null when none count. */
export function lastTodoWriteTasks(
  calls: readonly TodoWriteCall[]
): readonly NativeChatTask[] | null {
  for (let index = calls.length - 1; index >= 0; index -= 1) {
    const tasks = acceptedTodoWriteTasks(calls[index]!)
    if (tasks) {
      return tasks
    }
  }
  return null
}

/** Last step list in one session's records. Subagent rows and anything but todowrite are ignored. */
export function latestTodoTasksFromJournalRecords(
  records: readonly JournalTodoRecord[]
): readonly NativeChatTask[] | null {
  const ordered = records
    .filter((record) => record.root !== false)
    .slice()
    .sort((a, b) => a.sequence - b.sequence || (a.sequenceIndex ?? 0) - (b.sequenceIndex ?? 0))
  return lastTodoWriteTasks(ordered)
}
