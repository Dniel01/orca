import { selectAgentSessionCurrentRequests } from '../../../../../../src/shared/agent-session/requests/agent-session-current-requests'
import type { StructuredAgentSessionState } from '../../../../../../src/shared/agent-session/view/live-read/structured-agent-session-reducer'
import {
  structuredAgentSessionFollowUpsQueue,
  structuredAgentSessionQueueEnabled
} from '../../../../../../src/shared/agent-session/view/structured-agent-session-queued-cards'

/** Plain text joins the turn already running in this thread. Images and the hold menu's other choice still wait. */
export function mobileStructuredSendDelivery(
  queues: boolean,
  send: {
    alternate?: boolean
    text: string
    imageCount: number
    continuesUsageLimit?: boolean
  }
): 'queue-if-active' | undefined {
  if (
    !queues ||
    (!send.alternate &&
      send.imageCount === 0 &&
      send.continuesUsageLimit !== true &&
      send.text.trim() !== '')
  ) {
    return undefined
  }
  return 'queue-if-active'
}

/** The desktop's rule: the alternate flips the setting first, then the queue's own rules decide. */
export function mobileStructuredSendQueues(
  queueCapable: boolean,
  queueFollowUps: boolean,
  state: Pick<StructuredAgentSessionState, 'items' | 'currentRequests' | 'queuedMessages'>,
  send: { alternate?: boolean; isWorking: boolean; stopping: boolean } = {
    isWorking: false,
    stopping: false
  }
): boolean {
  return (
    queueCapable &&
    structuredAgentSessionQueueEnabled(
      structuredAgentSessionFollowUpsQueue(queueFollowUps, send),
      state,
      selectAgentSessionCurrentRequests(state)
    )
  )
}
