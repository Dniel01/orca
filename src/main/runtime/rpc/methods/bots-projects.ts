import { BotProjectsRead } from '../../../../shared/rpc-contract/bots-params'
import { readBotWorkedRepoIds } from '../../../bots/bot-worked-projects'
import { defineMethod, InvalidArgumentError, notShared } from '../core'

export const BOT_PROJECTS_METHOD = defineMethod({
  name: 'bots.projects',
  ...notShared('workspace'),
  params: BotProjectsRead,
  handler: async (params, { runtime }) => {
    runtime.bots.assertEnabled()
    const bot = runtime.bots.list().find((entry) => entry.id === params.botId)
    if (!bot) {
      throw new InvalidArgumentError('That bot is no longer on this computer.')
    }
    return { repoIds: await readBotWorkedRepoIds(runtime, bot) }
  }
})
