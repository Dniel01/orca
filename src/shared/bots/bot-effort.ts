// Which reasoning efforts a bot's agent and model take, for edits made outside the app (CLI and MCP).
import type { AgentSessionModelCatalogResult } from '../agent-session/agent-session-wire'
import { structuredModelEfforts } from '../agent-session/options/model-catalog/structured-agent-session-discovered-model'
import type { Bot } from '../bot-types'
import { botLaunchFromChoices, type BotLaunch } from './bot-launch'

/** Why `effort` can't be saved for `agent` on `model`, naming what can; null when it can. An effort the
 *  listing doesn't confirm is refused: a bot's chats run unattended, so nothing would show it was ignored. */
export function botEffortRefusal(
  agent: string,
  model: string | undefined,
  effort: string,
  catalog: AgentSessionModelCatalogResult
): string | null {
  // Rows read before a sign-out still say what each model takes; only an unread or partial list does not.
  if (catalog.origin === 'unknown' || catalog.listingInProgress || catalog.models.length === 0) {
    return `Could not read which efforts ${agent} takes, so nothing was changed. Check that it is installed and signed in, then try again.`
  }
  const rows = model
    ? catalog.models.filter((row) => row.id === model)
    : catalog.models.filter((row) => row.isDefault)
  if (model && rows.length === 0) {
    return `${agent} does not list the model ${model}, so its efforts are unknown and nothing was changed.`
  }
  // An agent that names no default model (Claude) could start on any of them, so a level must suit every one that takes any.
  const menus = (rows.length > 0 ? rows : catalog.models)
    .map((row) => structuredModelEfforts(row).map((choice) => choice.value))
    .filter((levels) => levels.length > 0)
  const on = model ? `${agent} on ${model}` : agent
  if (menus.length === 0) {
    return `${on} does not support reasoning effort. Nothing was changed.`
  }
  const allowed = menus[0]!.filter((level) => menus.every((levels) => levels.includes(level)))
  return allowed.includes(effort)
    ? null
    : `${on} does not support effort "${effort}". Use one of: ${allowed.join(', ')}. Nothing was changed.`
}

/** The bot's launch with `effort` set, or taken off with null; every other choice is kept. */
export function botLaunchWithEffort(
  launch: BotLaunch | undefined,
  effort: string | null
): BotLaunch | undefined {
  const { effort: _previous, ...options } = launch?.options ?? {}
  return botLaunchFromChoices({
    ...(launch?.model ? { model: launch.model } : {}),
    options: { ...options, ...(effort === null ? {} : { effort }) }
  })
}

/** The effort a bot's new chats start on; null follows the agent's default. */
export function botEffort(bot: Pick<Bot, 'launch'>): string | null {
  return bot.launch?.options?.effort ?? null
}
