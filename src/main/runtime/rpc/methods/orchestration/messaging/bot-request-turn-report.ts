// NeXus: the closing report a bot's turn gives, so a handoff never ends in silence.
import { structuredAgentSessionTurnReply } from '../../../../../../shared/agent-session/requests/structured-agent-session-turn-reply'
import { quietBotResultText } from '../../../../../../shared/bot-quiet-result'
import type { JournalSqlReads } from '../../../../../native-chat/agent-session-journal/journal-sql-reads'

/** A turn's answer as its chat shows it (prose after its last tool call), or '' when it stayed quiet
 *  or can't be read. */
export async function turnReport(reads: JournalSqlReads, turnId: string): Promise<string> {
  try {
    const { snapshot } = await reads.operationWindow({
      turnIds: [turnId],
      itemIds: [turnId],
      anchorsOnly: true,
      withoutToolOutput: true
    })
    const { botProse, prose } = structuredAgentSessionTurnReply(snapshot.items, turnId)
    return quietBotResultText(botProse || prose).trim()
  } catch {
    return ''
  }
}
