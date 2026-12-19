import type Database from '../../sqlite/sync-database'
import type { SqliteRow } from '../../sqlite/sqlite-statement'
import type { NativeChatTask } from '../../../shared/native-chat/input/task-lists/native-chat-task-list'
import { acceptedTodoWriteTasks } from '../../../shared/native-chat/input/task-lists/native-chat-latest-todo'
import { hasJournalLookupIndex } from './journal-sql-index-presence'
import type { JournalSqlScope } from './journal-sql-scope'

const PAGE = 8

type TodoCacheEntry = {
  floor: number
  head: number
  tasks: readonly NativeChatTask[] | null
}

type TodoPageStatement = {
  all: (...params: (string | number)[]) => readonly SqliteRow[]
}

const cacheByDb = new WeakMap<Database.Database, Map<string, TodoCacheEntry>>()
const statementsByDb = new WeakMap<
  Database.Database,
  { indexed: boolean; first: TodoPageStatement; next: TodoPageStatement }
>()

function cacheFor(db: Database.Database): Map<string, TodoCacheEntry> {
  const existing = cacheByDb.get(db)
  if (existing) {
    return existing
  }
  const created = new Map<string, TodoCacheEntry>()
  cacheByDb.set(db, created)
  return created
}

function selectList(indexed: boolean, continued: boolean): string {
  // The tool index is (session, epoch, sequence). Forcing it only works when the kind test
  // matches the index predicate exactly; a narrower kind = 'tool-call' has no query plan.
  const hint = indexed ? 'INDEXED BY journal_items_status_tool' : ''
  const older = continued ? ' AND (sequence,sequence_index,ordinal)<(?,?,?)' : ''
  return `SELECT sequence,sequence_index,ordinal,
      CASE WHEN json_valid(payload_json) THEN json_extract(payload_json,'$.body.name') END AS tool_name,
      CASE WHEN json_valid(payload_json) THEN json_extract(payload_json,'$.body.state') END AS tool_state,
      CASE WHEN json_valid(payload_json) THEN json_extract(payload_json,'$.body.input') END AS tool_input
    FROM journal_items ${hint}
    WHERE session_id=? AND epoch=? AND hidden=0 AND root=1
      AND kind IN ('tool-call','diff') AND sequence>?${older}
    ORDER BY sequence DESC,sequence_index DESC,ordinal DESC
    LIMIT ${PAGE}`
}

function statementsFor(db: Database.Database): {
  first: TodoPageStatement
  next: TodoPageStatement
} {
  const indexed = hasJournalLookupIndex(db, 'journal_items_status_tool')
  const cached = statementsByDb.get(db)
  if (cached && cached.indexed === indexed) {
    return cached
  }
  const created = {
    indexed,
    first: db.prepare(selectList(indexed, false)) as TodoPageStatement,
    next: db.prepare(selectList(indexed, true)) as TodoPageStatement
  }
  statementsByDb.set(db, created)
  return created
}

function tasksFromRow(row: SqliteRow): readonly NativeChatTask[] | undefined {
  if (typeof row.tool_name !== 'string') {
    return undefined
  }
  const state = typeof row.tool_state === 'string' ? row.tool_state : undefined
  return acceptedTodoWriteTasks({
    name: row.tool_name,
    input: row.tool_input,
    state,
    failed: state === 'failed'
  })
}

/** Newest accepted todowrite strictly after `afterSequence`, walking only that tail. */
function newerTodoTasks(
  scope: JournalSqlScope,
  afterSequence: number
): readonly NativeChatTask[] | undefined {
  const { first, next } = statementsFor(scope.db)
  let cursor: readonly [number, number, number] | undefined
  for (;;) {
    const rows = cursor
      ? next.all(...scope.prefix, afterSequence, ...cursor)
      : first.all(...scope.prefix, afterSequence)
    for (const row of rows) {
      scope.examined(row)
      const tasks = tasksFromRow(row)
      if (tasks) {
        return tasks
      }
    }
    const last = rows.at(-1)
    if (!last || rows.length < PAGE) {
      return undefined
    }
    const position: readonly [number, number, number] = [
      Number(last.sequence),
      Number(last.sequence_index),
      Number(last.ordinal)
    ]
    if (
      cursor &&
      position[0] === cursor[0] &&
      position[1] === cursor[1] &&
      position[2] === cursor[2]
    ) {
      return undefined
    }
    cursor = position
  }
}

function sameTasks(
  prev: readonly NativeChatTask[] | null,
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

/**
 * Latest root todowrite for this chat epoch. A repeat read at the same journal head does no
 * work. A newer head reads only tool calls written after the previous head, so a long chat
 * is not scanned again on every token.
 */
export function readJournalLatestTodoTasks(
  scope: JournalSqlScope,
  floor: number,
  headSequence: number
): readonly NativeChatTask[] | null {
  const cache = cacheFor(scope.db)
  const key = `${scope.sessionId}\0${scope.epoch}`
  const entry = cache.get(key)
  const sameEpoch = entry !== undefined && entry.floor === floor && headSequence >= entry.head
  if (sameEpoch && entry.head === headSequence) {
    return entry.tasks
  }
  const found = newerTodoTasks(scope, sameEpoch ? entry.head : floor)
  const next = sameEpoch ? (found === undefined ? entry.tasks : found) : (found ?? null)
  const tasks = entry && sameTasks(entry.tasks, next) ? entry.tasks : next
  cache.set(key, { floor, head: headSequence, tasks })
  return tasks
}
