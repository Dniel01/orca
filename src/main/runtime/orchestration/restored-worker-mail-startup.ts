import type { OrcaRuntimeService } from '../orca-runtime'
import type { agentQuestionNotices } from '../rpc/methods/orchestration/messaging/agent-question-notices'
import type { OrchestrationDb } from './db/orchestration-db'
import type { ChatStateReader } from '../../native-chat/agent-session-wire/observations/chat-turn-running'

type AgentQuestionNoticeArgs = Parameters<typeof agentQuestionNotices>

export function startRestoredWorkerMailLazy(
  runtime: OrcaRuntimeService,
  db: OrchestrationDb,
  isCurrent: () => boolean
): void {
  void import('../rpc/methods/orchestration/messaging/settled-worker-follow-through')
    .then(({ continueRestoredWorkerMailSoon }) => {
      if (isCurrent()) {
        continueRestoredWorkerMailSoon(runtime, db, isCurrent)
      }
    })
    .catch((error) => console.warn('[orchestration] Restored worker mail startup failed:', error))
}

export async function notifyAgentQuestionLazy(
  runtime: OrcaRuntimeService,
  taker: AgentQuestionNoticeArgs[1],
  ids: AgentQuestionNoticeArgs[2],
  chat: AgentQuestionNoticeArgs[3]
): ReturnType<typeof agentQuestionNotices> {
  const { agentQuestionNotices: notify } =
    await import('../rpc/methods/orchestration/messaging/agent-question-notices')
  return notify(runtime, taker, ids, chat)
}

/** An approval the owner gives at once is no news to the sender. */
const HELD_HANDOFF_DELAY_MS = 45_000

/** NeXus: looks again a moment after a chat pauses, and tells a held handoff's sender. */
export function heldHandoffWatch(
  runtime: OrcaRuntimeService
): (sessionId: string, readChat: ChatStateReader) => void {
  const pending = new Set<string>()
  return (sessionId, readChat) => {
    if (pending.has(sessionId)) {
      return
    }
    pending.add(sessionId)
    setTimeout(() => {
      pending.delete(sessionId)
      void import('../rpc/methods/orchestration/messaging/bot-handoff-held')
        .then(({ tellHeldHandoffs }) => tellHeldHandoffs(runtime, sessionId, readChat))
        .catch((error) => console.warn('[bots] could not tell a held handoff sender', error))
    }, HELD_HANDOFF_DELAY_MS).unref()
  }
}
