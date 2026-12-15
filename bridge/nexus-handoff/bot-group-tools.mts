import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { BOTS_FOLDERS_RUNTIME_CAPABILITY } from '../../src/shared/bot-runtime-capabilities.ts'
import { ownerRpcResult, resolveBotId } from './orca-owner-connection.mts'
import { runTool } from './tool-response.mts'

async function requireGroupsHost(): Promise<void> {
  const status = await ownerRpcResult<{ capabilities?: string[] }>('status.get', undefined)
  if (!status.capabilities?.includes(BOTS_FOLDERS_RUNTIME_CAPABILITY)) {
    throw new Error(
      'The installed Corner can’t arrange bot groups from here yet. Install the Corner update and try again. Nothing was changed.'
    )
  }
}

export function registerBotGroupTools(server: McpServer): void {
  server.registerTool(
    'list_bot_groups',
    {
      description:
        'List the groups the bots are sorted into in Corner’s sidebar (such as Coding), with the bots in each, and the bots in none.',
      inputSchema: {}
    },
    async () =>
      runTool(async () => {
        await requireGroupsHost()
        return ownerRpcResult('bots.folders.list', undefined)
      })
  )

  server.registerTool(
    'move_bots_to_group',
    {
      description:
        'Move bots to a group of Corner’s sidebar; a bot sits in one group. When a group has one lead, bots that join it and have no lead start working under it, and bots that leave stop.',
      inputSchema: {
        bots: z.array(z.string().min(1)).min(1).max(80).describe('Bot names or ids.'),
        group: z
          .string()
          .trim()
          .min(1)
          .max(40)
          .nullable()
          .describe('Group name from list_bot_groups. Null takes the bots out of their group.'),
        create: z.boolean().optional().describe('True makes the group if none has that name.')
      }
    },
    async ({ bots, group, create }) =>
      runTool(async () => {
        await requireGroupsHost()
        const botIds = [...new Set(await Promise.all(bots.map(resolveBotId)))]
        return ownerRpcResult('bots.folders.place', {
          botIds,
          folder: group,
          ...(create ? { create } : {})
        })
      })
  )
}
