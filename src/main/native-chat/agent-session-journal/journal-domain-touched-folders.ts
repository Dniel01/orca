import type { JournalSqlScope } from './journal-sql-scope'

/** Every spelling of a folder's path inside a saved tool call: plain, and with its spaces shell-escaped. */
function spellings(folder: string): string[] {
  const plain = JSON.stringify(folder).slice(1, -1)
  return plain.includes(' ') ? [plain, plain.replaceAll(' ', String.raw`\\ `)] : [plain]
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Which of `folders` the chat's tool calls and file changes name, by index. A sibling that only starts
 *  with the same name ("app" and "app-old") is not a match. */
export function readJournalDomainTouchedFolders(
  scope: JournalSqlScope,
  folders: readonly string[]
): number[] {
  const statement = scope.db.prepare(`SELECT payload_json
    FROM journal_items INDEXED BY journal_items_kind
    WHERE session_id=? AND epoch=? AND hidden=0 AND kind=?`)
  const pending = new Map(
    folders.map((folder, index) => [
      index,
      new RegExp(`(?:${spellings(folder).map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}_-])`, 'u')
    ])
  )
  const touched: number[] = []
  for (const kind of ['tool-call', 'diff']) {
    for (const row of statement.iterate(...scope.prefix, kind)) {
      if (pending.size === 0) {
        return touched
      }
      const payload = String(scope.examined(row).payload_json)
      for (const [index, pattern] of pending) {
        if (pattern.test(payload)) {
          pending.delete(index)
          touched.push(index)
        }
      }
    }
  }
  return touched
}
