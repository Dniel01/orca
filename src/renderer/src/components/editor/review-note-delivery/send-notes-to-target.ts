import { toast } from 'sonner'
import { useAppStore } from '@/store/index'
import { translate } from '@/i18n/i18n'
import { track } from '@/diagnostics/telemetry/telemetry'
import { agentKindForAgentType } from '@/lib/agent-status/aggregation/worktree-agent-status'
import { agentSendDisabledReasonLabel } from '@/lib/agent-session/messaging/agent-send-disabled-reason-label'
import '@/lib/agent-session/messaging/terminal/active-agent-note-send'
import {
  activeAgentNotesSendFailureMessage,
  type ActiveAgentNotesSendResult
} from '@/lib/agent-session/messaging/terminal/active-agent-note-send-result'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import {
  deriveNotesSendAgentTargets,
  type NotesSendAgentTarget
} from '@/lib/agent-session/messaging/notes-send-agent-targets'
import { getStructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-name-observation'
import { selectFocusedTab } from '@/lib/focused-chat-workers'
import { makePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import type { LaunchSource } from '../../../../../shared/telemetry/schemas/telemetry-property-schemas'

export type NotesSendDelivery = {
  prompt: string
  launchSource?: LaunchSource
  canSendPrompt?: () => boolean
  onPromptDelivered?: () => void
  /** Given each send's own result the moment its prompt is handed to an agent. */
  onPromptHandedOff?: (delivered: Promise<unknown>) => void
}

/** Hands the notes to `send`, with one toast that goes from sending to its outcome. */
export function deliverNotes(
  { prompt, launchSource = 'notes_send', canSendPrompt, ...delivery }: NotesSendDelivery,
  agentType: NotesSendAgentTarget['agentType'],
  structured: boolean,
  send: (prompt: string) => Promise<ActiveAgentNotesSendResult>
): void {
  if (!prompt.trim() || (canSendPrompt && !canSendPrompt())) {
    return
  }
  // Settle the loading toast in place: immediate sends can resolve before Sonner mounts, racing a separate dismissal.
  const pending = toast.loading(
    translate('auto.components.editor.ReviewNotesSendMenuContent.50f7e753ea', 'Sending notes...')
  )
  const sending = Promise.resolve()
    .then(() => send(prompt))
    .then((result) => {
      if (result.status === 'sent') {
        delivery.onPromptDelivered?.()
        // Match sidebar telemetry for follow-up notes sent through the dropdown.
        track('agent_prompt_sent', {
          agent_kind: agentKindForAgentType(agentType),
          launch_source: launchSource,
          request_kind: 'followup'
        })
        toast.success(
          translate('auto.components.editor.ReviewNotesSendMenuContent.bb9c69a0c9', 'Notes sent.'),
          { id: pending }
        )
        return
      }
      if (structured && result.status === 'unconfirmed') {
        toast.dismiss(pending)
        return
      }
      // Use a typed toast update; toast.message preserves the loading spinner.
      toast.info(
        activeAgentNotesSendFailureMessage(result.status, {
          explicitTarget: true,
          code: result.code
        }),
        { id: pending }
      )
    })
    .catch(() => {
      console.error('Failed to send notes:', { code: 'runtime-unverifiable' })
      toast.error(
        activeAgentNotesSendFailureMessage('status-unavailable', {
          explicitTarget: true,
          code: 'runtime-unverifiable'
        }),
        { id: pending }
      )
    })
  delivery.onPromptHandedOff?.(sending)
}

/** Why the target can't take the notes now, or null when it can. */
export function notesSendTargetRefusal(
  target: NotesSendAgentTarget,
  worktreeId: string
): string | null {
  const goneReason =
    target.messageTarget.kind === 'terminal'
      ? translate(
          'auto.components.editor.ReviewNotesSendMenu.terminalGone',
          'Terminal is no longer available'
        )
      : translate('auto.components.editor.ReviewNotesSendMenu.chatGone', 'Chat is no longer open')
  const current = currentNotesSendTargets(worktreeId).find(
    (candidate) => candidate.paneKey === target.paneKey
  )
  if (current?.status === 'eligible') {
    return null
  }
  return current?.disabledReason ? agentSendDisabledReasonLabel(current.disabledReason) : goneReason
}

function currentNotesSendTargets(worktreeId: string): NotesSendAgentTarget[] {
  return deriveNotesSendAgentTargets(
    useAppStore.getState(),
    worktreeId,
    getStructuredChatTabNames()
  )
}

/** Sends the notes to a picked agent, or says why it can't take them. */
export function sendNotesToTarget(
  worktreeId: string,
  target: NotesSendAgentTarget,
  delivery: NotesSendDelivery
): void {
  const refusal = notesSendTargetRefusal(target, worktreeId)
  if (refusal) {
    toast.message(refusal)
    return
  }
  deliverNotes(
    delivery,
    target.agentType,
    target.messageTarget.kind === 'structured-session',
    (prompt) => sendMessageToAgent({ worktreeId, prompt, target: target.messageTarget })
  )
}

/** The agent in the chat or terminal the workspace shows; null when it shows something else. */
function openChatTarget(worktreeId: string): NotesSendAgentTarget | null {
  const state = useAppStore.getState()
  const tab = selectFocusedTab(state, worktreeId)
  if (!tab) {
    return null
  }
  const targets = currentNotesSendTargets(worktreeId)
  if (tab.contentType !== 'terminal') {
    return targets.find((target) => target.tabId === tab.id) ?? null
  }
  const layout = state.terminalLayoutsByTabId[tab.entityId]
  const leafId = tab.viewMode === 'chat' ? layout?.chatLeafId : layout?.activeLeafId
  if (!leafId) {
    return null
  }
  const paneKey = makePaneKey(tab.entityId, leafId)
  return targets.find((target) => target.paneKey === paneKey) ?? null
}

/** Sends the notes to the chat on screen; false when there is none, so the caller can offer the list. */
export function sendNotesToOpenChat(worktreeId: string, delivery: NotesSendDelivery): boolean {
  const target = openChatTarget(worktreeId)
  if (!target) {
    return false
  }
  sendNotesToTarget(worktreeId, target, delivery)
  return true
}
