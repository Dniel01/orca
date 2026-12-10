// Agents that cannot load Orca's visuals skill learn of it from their standing instructions.

import { agentRoutingRules } from '../../agent-routing/agent-routing-rules'
import { botToolsOffInstruction } from '../../bots/bot-launch-tools'
import type { ReadOnlySessionMode } from '../../bots/bot-look-around-policy'
import type { StructuredAgentSessionLogger } from '../../native-chat/agent-session-wire/host/structured-agent-session-logger'
import {
  nativeChatVisualsSection,
  type NativeChatVisualsLaunch
} from '../../native-chat/conversation-files/native-chat-visuals-delivery'
import type { AcpLaunchSpec } from './acp-launch-contract'
import { acpLaunchInstructions, type AcpInstructionsLaunch } from './acp-instructions'

/** Whether standing instructions may reach this agent outside its workspace folder. */
export function standingInstructionsByChannel(spec: AcpLaunchSpec): boolean {
  return spec.instructions !== undefined && !spec.instructionsInWorkspace
}

/** Whether the visuals skill may reach this agent through its standing instructions. */
export function visualsByInstructions(spec: AcpLaunchSpec): boolean {
  return standingInstructionsByChannel(spec)
}

export type AcpInstructionsLaunchFields = Pick<
  AcpInstructionsLaunch,
  | 'sessionMeta'
  | 'resumeSessionMeta'
  | 'takesSessionMeta'
  | 'sessionMetaOptional'
  | 'aroundSessionOpen'
  | 'release'
>

/** Picks the optional launch fields carried from delivered instructions onto AcpStructuredLaunch. */
export function acpInstructionsLaunchFields(
  instructions: AcpInstructionsLaunch | null
): AcpInstructionsLaunchFields {
  if (!instructions) {
    return {}
  }
  return {
    ...(instructions.sessionMeta
      ? {
          sessionMeta: instructions.sessionMeta,
          takesSessionMeta: instructions.takesSessionMeta,
          ...(instructions.resumeSessionMeta
            ? { resumeSessionMeta: instructions.resumeSessionMeta }
            : {}),
          ...(instructions.sessionMetaOptional ? { sessionMetaOptional: true as const } : {})
        }
      : {}),
    ...(instructions.aroundSessionOpen
      ? { aroundSessionOpen: instructions.aroundSessionOpen }
      : {}),
    ...(instructions.release ? { release: instructions.release } : {})
  }
}

type AcpInstructionsLaunchInput = Omit<Parameters<typeof acpLaunchInstructions>[2], 'text'> & {
  /** The chat's own instructions; null for a chat that is no bot's. */
  own: string | null
  /** Why a bot's tools are off for this agent, which its instructions then say. */
  toolsOff: string | undefined
  readOnly: ReadOnlySessionMode | null
}

function joinInstructionText(...parts: (string | null | undefined)[]): string | null {
  const text = parts.filter((part): part is string => Boolean(part)).join('\n\n')
  return text || null
}

function withOptionalSessionMeta(
  launch: AcpInstructionsLaunch | null,
  hadOwnInstructions: boolean,
  resumeSessionMeta?: Record<string, unknown>
): AcpInstructionsLaunch | null {
  if (!launch) {
    return null
  }
  return {
    ...launch,
    ...(!hadOwnInstructions ? { sessionMetaOptional: true as const } : {}),
    ...(resumeSessionMeta ? { resumeSessionMeta } : {})
  }
}

/** Adds optional routing and visuals sections; neither stops a chat that would start without them. */
export async function acpInstructionsWithVisuals(
  spec: AcpLaunchSpec,
  deps: { dataDirectory: string; logger?: StructuredAgentSessionLogger },
  input: AcpInstructionsLaunchInput,
  unloadedVisuals: NativeChatVisualsLaunch | null
): Promise<{ launch: AcpInstructionsLaunch | null; visuals: boolean }> {
  const byChannel = standingInstructionsByChannel(spec)
  // Cursor's rule file exists only while a session opens, so routing may use it.
  const routingChannel = byChannel || (spec.instructions !== undefined && spec.agent === 'cursor')
  const routing =
    routingChannel && input.own === null && !input.readOnly ? agentRoutingRules() : null
  const visualsSection =
    unloadedVisuals && byChannel
      ? nativeChatVisualsSection(
          unloadedVisuals.skill,
          spec.sharedServer ? unloadedVisuals.folder : undefined
        )
      : null
  const resumeSessionMeta =
    visualsSection && spec.sharedServer && unloadedVisuals
      ? spec.instructions?.resumeVisualsMeta?.(unloadedVisuals.folder)
      : undefined
  const hadOwn = input.own !== null
  const core = joinInstructionText(
    input.own,
    input.toolsOff && botToolsOffInstruction(input.toolsOff)
  )

  const deliver = async (text: string | null) => {
    if (!text) {
      return null
    }
    return acpLaunchInstructions(spec, deps.dataDirectory, { ...input, text })
  }

  if (routing || visualsSection) {
    const withRouting = joinInstructionText(routing, core, visualsSection)
    const withoutRouting = joinInstructionText(core, visualsSection)
    try {
      const launch = await deliver(withRouting)
      return {
        launch: withOptionalSessionMeta(launch, hadOwn, resumeSessionMeta),
        visuals: !!visualsSection
      }
    } catch (error) {
      if (routing) {
        deps.logger?.warn(
          `${spec.agent} cannot take the agent routing instructions; the chat has no routing rules`,
          {
            scope: 'agentRouting.acp',
            sessionId: input.sessionId,
            error
          }
        )
      }
      if (withoutRouting && withoutRouting !== withRouting) {
        try {
          const launch = await deliver(withoutRouting)
          return {
            launch: withOptionalSessionMeta(launch, hadOwn, resumeSessionMeta),
            visuals: !!visualsSection
          }
        } catch (visualsError) {
          if (visualsSection) {
            deps.logger?.warn(
              `${spec.agent} cannot take the visuals instructions; the chat has no visuals`,
              {
                scope: 'nativeChatVisuals.acp',
                sessionId: input.sessionId,
                error: visualsError
              }
            )
          }
        }
      } else if (visualsSection) {
        deps.logger?.warn(
          `${spec.agent} cannot take the visuals instructions; the chat has no visuals`,
          {
            scope: 'nativeChatVisuals.acp',
            sessionId: input.sessionId,
            error
          }
        )
      }
    }
  }

  return {
    launch: await acpLaunchInstructions(spec, deps.dataDirectory, { ...input, text: core }),
    visuals: false
  }
}
