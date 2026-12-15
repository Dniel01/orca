import type { AgentSessionModelCatalogResult } from '../../src/shared/agent-session/agent-session-wire.ts'
import {
  CLAUDE_STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY,
  STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY
} from '../../src/shared/agent-session/capabilities/agent-session-runtime-capabilities.ts'
import {
  AGENT_SESSION_COHERENT_MODEL_CATALOG_CAPABILITY,
  PI_STRUCTURED_DIALOGS_RUNTIME_CAPABILITY,
  STRUCTURED_AGENT_SESSION_REGISTERED_AGENTS_RUNTIME_CAPABILITY
} from '../../src/shared/agent-session/capabilities/structured-agent-session-surface-capabilities.ts'
import { AGENT_MODEL_CATALOG_REQUEST_TIMEOUT_MS } from '../../src/shared/agent-session/options/model-catalog/agent-model-catalog-request-timeout.ts'
import { BOTS_LAUNCH_NEW_CHATS_ONLY_RUNTIME_CAPABILITY } from '../../src/shared/bot-runtime-capabilities.ts'
import type { Bot } from '../../src/shared/bot-types.ts'
import {
  botEffort,
  botEffortRefusal,
  botLaunchWithEffort
} from '../../src/shared/bots/bot-effort.ts'
import type { BotLaunch } from '../../src/shared/bots/bot-launch.ts'
import { ownerRpcResult } from './orca-owner-connection.mts'

/** The host lists models only to a client that says it reads structured chats, as the CLI does. */
const MODEL_CATALOG_CLIENT_CAPABILITIES = [
  STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY,
  CLAUDE_STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY,
  STRUCTURED_AGENT_SESSION_REGISTERED_AGENTS_RUNTIME_CAPABILITY,
  PI_STRUCTURED_DIALOGS_RUNTIME_CAPABILITY,
  AGENT_SESSION_COHERENT_MODEL_CATALOG_CAPABILITY
] as const

/** Absent keeps what is saved; null goes back to the default. */
export type BotLaunchEdit = { agent?: string; model?: string | null; effort?: string | null }

/** The launch an edit leaves. A launch belongs to its agent, and only the effort follows to another model. */
export function editedBotLaunch(
  bot: Pick<Bot, 'agent' | 'launch'>,
  edit: BotLaunchEdit
): BotLaunch | undefined {
  const saved = edit.agent && edit.agent !== bot.agent ? undefined : bot.launch
  if (edit.model === undefined || (edit.model && edit.model === saved?.model)) {
    return edit.effort === undefined ? saved : botLaunchWithEffort(saved, edit.effort)
  }
  const savedEffort = edit.model === null ? null : botEffort({ launch: saved })
  return botLaunchWithEffort(
    edit.model ? { model: edit.model } : undefined,
    edit.effort === undefined ? savedEffort : edit.effort
  )
}

/** An older app would switch open chats too, so an effort edit stops here before saving anything. */
export async function requireNewChatsOnlyHost(): Promise<void> {
  const status = await ownerRpcResult<{ capabilities?: string[] }>('status.get', undefined)
  if (!status.capabilities?.includes(BOTS_LAUNCH_NEW_CHATS_ONLY_RUNTIME_CAPABILITY)) {
    throw new Error(
      'The installed Corner can’t change a bot’s effort without changing its open chats yet. Install the Corner update and try again. Nothing was changed.'
    )
  }
}

export async function assertBotEffortSupported(
  agent: string,
  launch: BotLaunch | undefined
): Promise<void> {
  const effort = botEffort({ launch })
  if (!effort) {
    return
  }
  const catalog = await ownerRpcResult<AgentSessionModelCatalogResult>(
    'agentSession.modelCatalog',
    { agent, waitForListing: true },
    AGENT_MODEL_CATALOG_REQUEST_TIMEOUT_MS,
    MODEL_CATALOG_CLIENT_CAPABILITIES
  )
  const refusal = botEffortRefusal(agent, launch?.model, effort, catalog)
  if (refusal) {
    throw new Error(refusal)
  }
}

/** `orca bot set … --effort …`, however the flag is written. */
export function isBotEffortCommand(args: readonly string[]): boolean {
  return (
    args.includes('bot') &&
    args.includes('set') &&
    args.some((arg) => arg === '--effort' || arg.startsWith('--effort='))
  )
}
