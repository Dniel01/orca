/** When an answered handoff's work ended, so the sender's dock stops counting the bot's later,
 *  unrelated workers for it. */

import type { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import type { AgentSessionJournalReads } from '../../../../../native-chat/agent-session-journal/journal-reads'
import { hasPendingFollowUpMail } from '../../../../orchestration/mailbox/questions/question-reconcile'
import { chatHandles, sessionMailboxes } from './bot-status-waiting-ask'
import { canonicalOrcaSessionId } from '../../../../orchestration/addressing/session-lineage/canonical-orca-session-id'
import { isOrcaSessionId } from '../../../../../../shared/agent-session/identity/orca-session-address'

// The partial idx_dispatch_active_creator_orca_session holds only running dispatches, keyed by
// creator: the check seeks this chat's own, reading neither its finished ones nor other chats'.
export const ACTIVE_DISPATCH_SQL = `SELECT 1 FROM dispatch_contexts INDEXED BY idx_dispatch_active_creator_orca_session
  WHERE creator_orca_session_id IN (?, ?) AND status IN ('pending', 'dispatched') LIMIT 1`

/** Something the chat started still runs: its workers' reports wake it again on its requests.
 *  A turn after /clear runs as the successor session, but its workers' creator is the /clear root. */
export function botChatWorking(db: OrchestrationDb, sessionId: string): boolean {
  const root = isOrcaSessionId(sessionId) ? canonicalOrcaSessionId(sessionId) : sessionId
  return db.db.prepare(ACTIVE_DISPATCH_SQL).get(sessionId, root) !== undefined
}

const PULLED_SINCE = new Date().toISOString().slice(0, 19).replace('T', ' ')

/** NeXus: open handoffs this chat read by checking its mail inside a turn that other mail opened. No
 *  turn was ever handed them, so attribution misses them and their sender would hear nothing.
 *  Only ones sent since Orca started: an older one's turn is long over. */
export function pulledHandoffs(db: OrchestrationDb, botId: string, sessionId: string): string[] {
  const mailboxes = sessionMailboxes(db, chatHandles(sessionId))
  return db.db
    .prepare(
      `SELECT r.message_id AS id FROM bot_requests r INDEXED BY idx_bot_requests_to_bot
       JOIN messages m ON m.id = r.message_id
       LEFT JOIN bot_request_outcomes o ON o.message_id = r.message_id
       WHERE r.to_bot_id = ? AND r.purpose = 'handoff' AND r.created_at >= ?
         AND m.read = 1 AND m.delivered_at IS NULL
         AND m.to_handle IN (${mailboxes.map(() => '?').join(', ')})
         AND (o.message_id IS NULL OR (o.outcome = 'answered' AND o.ended_at IS NULL))`
    )
    .all(botId, PULLED_SINCE, ...mailboxes)
    .flatMap(({ id }) => (typeof id === 'string' ? [id] : []))
}

/** An answered handoff's work ended: a successful turn on it is still the chat's newest, nothing the
 *  chat started runs, and no mail is on its way to wake it on the handoff again. The first end
 *  stands. Returns the handoffs closed here whose reply came well before, so it wasn't the result. */
export async function closeEndedHandoffs(
  db: OrchestrationDb,
  botId: string,
  {
    sessionId,
    turnId,
    reads,
    requestIds,
    turnMailIds
  }: {
    sessionId: string
    turnId: string
    reads: Pick<AgentSessionJournalReads, 'input'>
    requestIds: readonly string[]
    /** Mail the ended turn itself took: its send rows may not be retired yet. */
    turnMailIds: ReadonlySet<string>
  }
): Promise<string[]> {
  // Only handoffs answered and not yet closed: a later turn on the same acting turn stops here.
  const closing = requestIds.filter((id) => {
    if (db.getBotRequest(id)?.purpose !== 'handoff') {
      return false
    }
    const end = db.getBotRequestOutcomeEnd(id)
    return end?.endedAt === null && (end.outcome === 'answered' || end.outcome === 'posted')
  })
  if (closing.length === 0) {
    return []
  }
  // Between turns, and this turn is still the newest. The last await: nothing interleaves below.
  const { results } = await reads.input({
    kind: 'batch',
    reads: [{ kind: 'newest-turn' }, { kind: 'pending-submissions' }]
  })
  const [newest, pending] = results
  if (
    newest?.kind !== 'newest-turn' ||
    pending?.kind !== 'pending-submissions' ||
    newest.turn?.turnId !== turnId ||
    newest.turn.state === 'running' ||
    pending.submissions.length > 0
  ) {
    return []
  }
  if (botChatWorking(db, sessionId)) {
    return []
  }
  const own = new Set([...turnMailIds, ...requestIds])
  // A card reserved for this chat that this turn didn't take opens a later turn on the handoff.
  const held = db.db
    .prepare('SELECT message_id FROM structured_mail_sends WHERE session_id = ?')
    .all(sessionId)
  if (held.some(({ message_id }) => typeof message_id === 'string' && !own.has(message_id))) {
    return []
  }
  const handles = chatHandles(sessionId)
  if (hasPendingFollowUpMail(db, sessionMailboxes(db, handles), [...own])) {
    return []
  }
  return closing.filter(
    (id) =>
      !db.hasOpenChildBotRequest({ fromBotId: botId, fromHandles: handles, parentId: id }) &&
      db.recordBotHandoffEnded(id) &&
      repliedEarly(db, id)
  )
}

/** NeXus: a last reply this long before the work ended was "I'm on it", not the result. */
const EARLY_REPLY_MS = 60_000

function repliedEarly(db: OrchestrationDb, id: string): boolean {
  const request = db.getMessageById(id)
  const last = db.db
    .prepare('SELECT MAX(created_at) AS at FROM messages WHERE thread_id = ? AND reply_to = ?')
    .get(request?.thread_id ?? id, id)
  // SQLite's datetime('now') is UTC with no zone.
  const at = typeof last?.at === 'string' ? Date.parse(`${last.at.replace(' ', 'T')}Z`) : Number.NaN
  return Date.now() - at >= EARLY_REPLY_MS
}
