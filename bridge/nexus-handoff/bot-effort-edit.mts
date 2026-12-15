import type { AgentSessionModelCatalogResult } from '../../src/shared/agent-session/agent-session-wire.ts'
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
    AGENT_MODEL_CATALOG_REQUEST_TIMEOUT_MS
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
