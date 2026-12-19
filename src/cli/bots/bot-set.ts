import { z } from 'zod'
import type { AgentSessionModelCatalogResult } from '../../shared/agent-session/agent-session-wire'
import { AGENT_MODEL_CATALOG_REQUEST_TIMEOUT_MS } from '../../shared/agent-session/options/model-catalog/agent-model-catalog-request-timeout'
import { BOTS_LAUNCH_NEW_CHATS_ONLY_RUNTIME_CAPABILITY } from '../../shared/bot-runtime-capabilities'
import type { Bot } from '../../shared/bot-types'
import type { BotUpdateParams } from '../../shared/rpc-contract/bots-params'
import { botEffort, botEffortRefusal, botLaunchWithEffort } from '../../shared/bots/bot-effort'
import { getRequiredStringFlag } from '../arguments/flags'
import { applyBotAgentSetupEdit, getBotAgentSetupEdit } from '../automations/automation-bot-create'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { callBots, findBot } from './bot'

/** `--effort default`: the bot stops naming an effort and follows its agent's. */
const DEFAULT_EFFORT = 'default'

const HostStatus = z.object({ capabilities: z.array(z.string()).optional() })

/** An older host would move open chats too, so it is refused before anything is saved. */
function updateNewChatsOnly(client: HandlerContext['client'], params: Record<string, unknown>) {
  const request = { ...params, openChats: 'keep' }
  return client.call<{ bot: Bot }>('bots.update', request, {
    requestSelection: {
      paramsForStatus: (raw) => {
        const status = HostStatus.safeParse(raw)
        if (
          !status.success ||
          !status.data.capabilities?.includes(BOTS_LAUNCH_NEW_CHATS_ONLY_RUNTIME_CAPABILITY)
        ) {
          throw new RuntimeClientError(
            'incompatible_runtime',
            'This app can’t change a bot’s effort without changing its open chats yet. Update it and try again; nothing was changed.'
          )
        }
        return request
      }
    }
  })
}

export const BOT_SET_HANDLERS: Record<string, CommandHandler> = {
  'bot set': async ({ flags, client, json }) => {
    const selector = getRequiredStringFlag(flags, 'bot')
    const naming = flags.has('ceo')
    const clearing = flags.has('no-ceo')
    if (naming && clearing) {
      throw new RuntimeClientError('invalid_argument', 'Pass --ceo or --no-ceo, not both.')
    }
    const edit = getBotAgentSetupEdit(flags)
    if (edit?.kind !== 'set' && !naming && !clearing) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Pass --model, --effort, --ceo or --no-ceo.'
      )
    }

    const bot = await findBot(client, selector)
    const updates: BotUpdateParams['updates'] = {}
    if (naming || clearing) {
      updates.ceo = naming
    }
    if (edit?.kind !== 'set') {
      const result = await callBots<{ bot: Bot }>(client, 'bots.update', {
        botId: bot.id,
        updates
      })
      printResult(result, json, ({ bot: updated }) =>
        naming ? `Named ${updated.name} CEO.` : `Removed ${updated.name} as CEO.`
      )
      return
    }
    const toDefault = edit.effort === DEFAULT_EFFORT
    const edited = applyBotAgentSetupEdit(
      bot,
      toDefault ? { ...edit, effort: undefined } : edit
    )?.launch
    const launch = toDefault ? botLaunchWithEffort(edited, null) : edited
    if (
      (!launch && !toDefault) ||
      (flags.has('model') && launch?.model !== flags.get('model')) ||
      (flags.has('effort') && !toDefault && launch?.options?.effort !== flags.get('effort'))
    ) {
      throw new RuntimeClientError('invalid_argument', 'Invalid launch choice')
    }
    // A kept effort is checked too: the new model may not take it.
    const effort = launch?.options?.effort
    if (effort) {
      const { result: catalog } = await client.call<AgentSessionModelCatalogResult>(
        'agentSession.modelCatalog',
        { agent: bot.agent, waitForListing: true },
        { timeoutMs: AGENT_MODEL_CATALOG_REQUEST_TIMEOUT_MS }
      )
      const refusal = botEffortRefusal(bot.agent, launch?.model, effort, catalog)
      if (refusal) {
        throw new RuntimeClientError('invalid_argument', refusal)
      }
    }

    const params = { botId: bot.id, updates: { ...updates, launch: launch ?? null } }
    const newChatsOnly = flags.has('effort')
    const result = newChatsOnly
      ? await updateNewChatsOnly(client, params)
      : await callBots<{ bot: Bot }>(client, 'bots.update', params)
    printResult(result, json, ({ bot: updated }) => {
      const model = updated.launch?.model ?? 'the default model'
      const saved = botEffort(updated)
      const launchLine = `Updated ${updated.name} to use ${model} (effort ${saved ?? 'default'}). ${
        newChatsOnly
          ? 'New chats start on it; open chats stay as they are.'
          : 'On hosts that sync bot settings to open chats, chats using its defaults switch on their next turn.'
      }`
      const ceoLine = naming
        ? `Named ${updated.name} CEO.`
        : clearing
          ? `Removed ${updated.name} as CEO.`
          : ''
      return ceoLine ? `${launchLine} ${ceoLine}` : launchLine
    })
  }
}
