import type { AgentJournalSkillRef } from '../../../../../../src/shared/agent-session/journal/agent-session-journal-types'
import {
  SkillRefLimitError,
  structuredAgentSessionSendBody,
  type StructuredAgentSessionAttachment
} from '../../../../../../src/shared/agent-session/requests/structured-agent-session-send-mutation'
import { MAX_SKILL_REFS } from '../../../../../../src/shared/rpc-contract/structured-agent-session/structured-agent-session-message-params'
import { nativeChatTextWithFileReferences } from '../attachments/mobile-native-chat-file-attachment'
import type { MobileNativeChatSendErrorReporter } from './use-mobile-native-chat-send-error'

export type StructuredMobileSendAttachment =
  | (StructuredAgentSessionAttachment & { kind?: 'image'; id?: string })
  | { kind: 'file'; id?: string; path: string }

export type MobileStructuredSendWireBody =
  | {
      ok: true
      wireText: string
      imageAttachments: StructuredAgentSessionAttachment[]
      skills: readonly AgentJournalSkillRef[]
      body: ReturnType<typeof structuredAgentSessionSendBody>
    }
  | { ok: false; reason: 'skill-limit' | 'empty-body' }

export function buildMobileStructuredSendWireBody(
  messageText: string,
  sendAttachments: readonly StructuredMobileSendAttachment[],
  pickedSkills: readonly AgentJournalSkillRef[] | undefined,
  takesSkills: boolean | undefined
): MobileStructuredSendWireBody {
  const imageAttachments: StructuredAgentSessionAttachment[] = []
  const files: { path: string }[] = []
  for (const attachment of sendAttachments) {
    if (attachment.kind === 'file') {
      files.push(attachment)
    } else {
      imageAttachments.push(attachment)
    }
  }
  const wireText = nativeChatTextWithFileReferences(messageText, files)
  const skills = takesSkills ? (pickedSkills ?? []) : []
  let body: ReturnType<typeof structuredAgentSessionSendBody>
  try {
    body = structuredAgentSessionSendBody(wireText, imageAttachments, skills)
  } catch (error) {
    if (!(error instanceof SkillRefLimitError)) {
      throw error
    }
    return { ok: false, reason: 'skill-limit' }
  }
  if (body.blocks.length === 0) {
    return { ok: false, reason: 'empty-body' }
  }
  return { ok: true, wireText, imageAttachments, skills, body }
}

export function rejectMobileStructuredSendWireBody(
  result: MobileStructuredSendWireBody,
  onSendError: MobileNativeChatSendErrorReporter
): result is Extract<MobileStructuredSendWireBody, { ok: false }> {
  if (result.ok) {
    return false
  }
  if (result.reason === 'skill-limit') {
    onSendError(
      `Message not sent. Keep at most ${MAX_SKILL_REFS} selected skill files and try again.`
    )
  }
  return true
}
