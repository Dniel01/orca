/** NeXus: a bot stopped halfway through a handoff because its chat asks its owner something. Its
 *  sender is told once, so it neither waits in the dark nor takes the job for finished. */

import type { OrcaRuntimeService } from '../../../../orca-runtime'
import { botOfSession } from '../../../../../bots/bot-session-tabs'
import { requireStructuredHost } from '../../../../../bots/bot-chat-session'
import { botRequestsTurnAnswered } from '../../../../../bots/bot-turn-answered-requests'
import {
  chatAwaitsPerson,
  type ChatStateReader
} from '../../../../../native-chat/agent-session-wire/observations/chat-turn-running'
import { ensureSenderRecords, tellSenderHeld } from './bot-request-sender-notice'

export async function tellHeldHandoffs(
  runtime: OrcaRuntimeService,
  sessionId: string,
  readChat: ChatStateReader
): Promise<void> {
  if (!botOfSession(runtime.bots, sessionId)) {
    return
  }
  const state = await readChat(sessionId)
  const turn = state?.latestRequest
  if (!state || !chatAwaitsPerson(state) || turn?.kind !== 'turn') {
    return
  }
  const db = runtime.getOrchestrationDb()
  const reads = await (await requireStructuredHost(runtime)).journalReads(sessionId)
  const requestIds = await botRequestsTurnAnswered(
    reads,
    turn.id,
    (messageId) => db.getBotRequest(messageId)?.purpose === 'handoff',
    { reportFallback: true }
  )
  const messages = requestIds.map((id) => db.getMessageById(id))
  await ensureSenderRecords(runtime, messages)
  for (const message of messages) {
    if (message) {
      tellSenderHeld(runtime, db, message)
    }
  }
}
