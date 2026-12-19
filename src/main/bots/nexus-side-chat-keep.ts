// NeXus: side chats a team's work runs through are never closed on their own. A chat that handed
// work to another bot (the way the CEO directs the bots), or took such a handoff, stays open, and so
// does one still watching an open pull request. Everything else follows Orca's auto-close.
import {
  formatOrcaSessionAddress,
  type OrcaSessionId
} from '../../shared/agent-session/identity/orca-session-address'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'

const HANDOFF_SQL = `SELECT 1 FROM bot_requests r JOIN messages m ON m.id = r.message_id
  WHERE r.purpose = 'handoff' AND (m.from_handle = ?1 OR m.to_handle = ?1) LIMIT 1`

/** Whether any of the chat's ids sent a bot another bot's work, or received it. */
export function nexusChatHandedWork(
  db: OrchestrationDb | null,
  fromIds: readonly OrcaSessionId[]
): boolean {
  if (!db) {
    return false
  }
  try {
    const stmt = db.db.prepare(HANDOFF_SQL)
    return fromIds.some((id) => Boolean(stmt.get(formatOrcaSessionAddress(id))))
  } catch {
    // An unreadable record keeps the chat: closing is the step that cannot be taken back.
    return true
  }
}

/** Whether the bot still watches a pull request that is not merged or closed from one of these chats. */
export async function nexusChatWatchesOpenPr(
  existingStore: (() => Promise<NexusPrWatchReader | null>) | undefined,
  botId: string,
  chatIds: readonly string[]
): Promise<boolean> {
  if (!existingStore) {
    return false
  }
  try {
    const store = await existingStore()
    // A store without PR watches (an older worker) has none to keep a chat for.
    return typeof store?.prWatchOpenInChats === 'function'
      ? await store.prWatchOpenInChats(botId, chatIds)
      : false
  } catch {
    // An unreadable record keeps the chat: closing is the step that cannot be taken back.
    return true
  }
}

type NexusPrWatchReader = {
  prWatchOpenInChats?: (botId: string, chatIds: readonly string[]) => Promise<boolean> | boolean
}
