// Agents that cannot load Orca's visuals skill learn of it from their standing instructions.

import { agentRoutingRules } from '../../agent-routing/agent-routing-rules'
import { botToolsOffInstruction } from '../../bots/bot-launch-tools'
import type { ReadOnlySessionMode } from '../../bots/bot-look-around-policy'
import type { StructuredAgentSessionLogger } from '../../native-chat/agent-session-wire/host/structured-agent-session-logger'
import {
  LEGACY_NATIVE_CHAT_VISUALS_DIR_ENV,
  NATIVE_CHAT_SCRATCH_DIR_ENV,
  nativeChatSharedToolVisualsSection,
  nativeChatVisualsSection,
  withNativeChatVisualsEnv,
  type NativeChatVisualsLaunch
} from '../../native-chat/conversation-files/native-chat-visuals-delivery'
import type { AcpLaunchSpec } from './acp-launch-contract'
import { acpLaunchInstructions, type AcpInstructionsLaunch } from './acp-instructions'

/** Whether standing instructions may reach this agent outside its workspace folder. */
export function standingInstructionsByChannel(spec: AcpLaunchSpec): boolean {
  return spec.instructions !== undefined && !spec.instructionsInWorkspace
}

/** Whether a launch may prepare inline visuals; guards read-only/tool-free in depth beside composition. */
export function canLoadAcpVisuals(
  spec: AcpLaunchSpec,
  basis: { readOnly: ReadOnlySessionMode | null; toolFree: boolean }
): boolean {
  return (
    !basis.readOnly &&
    !basis.toolFree &&
    (Boolean(spec.skillRoots) ||
      visualsByInstructions(spec) ||
      spec.sharedToolProcess?.deliverVisuals === true)
  )
}

export type AcpVisualsLaunchFields = AcpInstructionsLaunchFields & {
  /** Per-chat directories granted to the session (such as the inline visuals scratch folder). */
  additionalDirectories?: readonly string[]
  /** This chat's own inline visuals scratch folder, when visuals were prepared for the launch. */
  visualsScratchFolder?: string
  /** Per-chat inline visuals instructions published through a shared tool process plugin. */
  sharedToolVisualsPrompt?: string
}

/** Bundles instruction/visual launch fields, per-chat CLI `--add-dir` paths, and visuals env hooks. */
export function acpVisualsLaunch(
  spec: Pick<AcpLaunchSpec, 'sharedServer' | 'sharedToolProcess'>,
  instructions: AcpInstructionsLaunch | null,
  visuals: NativeChatVisualsLaunch | null
): {
  cliDirs?: readonly string[]
  fields: AcpVisualsLaunchFields
  applyEnv: (env: Record<string, string>) => Record<string, string>
  envToDelete: readonly string[]
} {
  const dirs = visuals ? [visuals.folder] : undefined
  const sharedToolVisualsPrompt =
    spec.sharedToolProcess?.deliverVisuals && visuals
      ? nativeChatSharedToolVisualsSection(visuals.skill, visuals.folder)
      : undefined
  return {
    // Shared servers and shared tool processes serve multiple chats, so per-chat dirs never go on CLI argv.
    ...(!spec.sharedServer && !spec.sharedToolProcess && dirs ? { cliDirs: dirs } : {}),
    fields: {
      ...acpInstructionsLaunchFields(instructions),
      ...(dirs ? { additionalDirectories: dirs } : {}),
      ...(visuals ? { visualsScratchFolder: visuals.folder } : {}),
      ...(sharedToolVisualsPrompt ? { sharedToolVisualsPrompt } : {})
    },
    applyEnv: (env) => withNativeChatVisualsEnv(env, visuals),
    // An inherited scratch directory belongs to a different chat.
    envToDelete: [
      ...(visuals ? [] : [NATIVE_CHAT_SCRATCH_DIR_ENV]),
      LEGACY_NATIVE_CHAT_VISUALS_DIR_ENV
    ]
  }
}

/** Whether the visuals skill may reach this agent through its standing instructions. */
export function visualsByInstructions(spec: AcpLaunchSpec): boolean {
  return standingInstructionsByChannel(spec)
}

function optionalAroundSessionOpen(
  agent: AcpLaunchSpec['agent'],
  sessionId: string,
  place: NonNullable<AcpInstructionsLaunch['aroundSessionOpen']>,
  logger?: StructuredAgentSessionLogger
): NonNullable<AcpInstructionsLaunch['aroundSessionOpen']> {
  return async (cwd) => {
    try {
      return await place(cwd)
    } catch (error) {
      logger?.warn(`${agent} cannot place the visuals instructions; the chat has no visuals`, {
        scope: 'nativeChatVisuals.acp',
        sessionId,
        cwd,
        error
      })
      return async () => undefined
    }
  }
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
  resumeSessionMeta?: Record<string, unknown>,
  placement?: {
    agent: AcpLaunchSpec['agent']
    sessionId: string
    logger?: StructuredAgentSessionLogger
  }
): AcpInstructionsLaunch | null {
  if (!launch) {
    return null
  }
  // Without the chat's own instructions, failing to place the optional sections must not stop it.
  const aroundSessionOpen =
    !hadOwnInstructions && placement && launch.aroundSessionOpen
      ? optionalAroundSessionOpen(
          placement.agent,
          placement.sessionId,
          launch.aroundSessionOpen,
          placement.logger
        )
      : undefined
  return {
    ...launch,
    ...(!hadOwnInstructions ? { sessionMetaOptional: true as const } : {}),
    ...(aroundSessionOpen ? { aroundSessionOpen } : {}),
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
  const placement = { agent: spec.agent, sessionId: input.sessionId, logger: deps.logger }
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
        launch: withOptionalSessionMeta(launch, hadOwn, resumeSessionMeta, placement),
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
            launch: withOptionalSessionMeta(launch, hadOwn, resumeSessionMeta, placement),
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
