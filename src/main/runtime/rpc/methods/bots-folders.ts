// NeXus: the owner's bot groups in the sidebar, read and edited from outside the window.
import { randomUUID } from 'node:crypto'
import {
  normalizeBotFolders,
  withBotsPlaced,
  withSavedBotFolder,
  type BotFolder
} from '../../../../shared/bots/bot-folder'
import { botFolderTeamChanges } from '../../../../shared/bots/bot-leads'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { BotFoldersPlace } from '../../../../shared/rpc-contract/bots-params'
import { defineMethod, InvalidArgumentError, type RpcContext } from '../core'
import { ownerOnly } from './bots-caller-gates'
import { updateBot } from './bots-update'

const REFUSAL = 'Only your owner arranges the bot groups.'

const botKey = (id: string): string => `${LOCAL_EXECUTION_HOST_ID}/${id}`

function listing(context: RpcContext, folders: readonly BotFolder[]) {
  const names = new Map(context.runtime.bots.list().map((bot) => [botKey(bot.id), bot.name]))
  const inFolder = new Set(folders.flatMap((folder) => folder.botIds))
  return {
    folders: folders.map((folder) => ({
      id: folder.id,
      name: folder.name,
      bots: folder.botIds.flatMap((id) => names.get(id) ?? [])
    })),
    ungrouped: [...names].flatMap(([id, name]) => (inFolder.has(id) ? [] : [name]))
  }
}

const savedFolders = (context: RpcContext): BotFolder[] =>
  normalizeBotFolders(context.runtime.getUIState().botFolders)

function folderNamed(folders: readonly BotFolder[], name: string): BotFolder | undefined {
  const wanted = name.trim().toLowerCase()
  return folders.find((folder) => folder.name.toLowerCase() === wanted)
}

/** The folder called `name`, made first when asked to; `folders` is the list that holds it. */
function targetFolder(
  folders: BotFolder[],
  name: string,
  create: boolean
): { folders: BotFolder[]; target: BotFolder } {
  const found = folderNamed(folders, name)
  if (found) {
    return { folders, target: found }
  }
  if (!create) {
    const names = folders.map((folder) => folder.name).join(', ') || 'none'
    throw new InvalidArgumentError(
      `No group is called ${JSON.stringify(name)}. Groups: ${names}. Nothing was changed.`
    )
  }
  const made = { id: `folder-${randomUUID()}`, name, botIds: [], conversationIds: [] }
  const withMade = withSavedBotFolder(folders, made)
  const target = withMade.find((folder) => folder.id === made.id)
  if (!target) {
    throw new InvalidArgumentError('There is no room for another group. Nothing was changed.')
  }
  return { folders: withMade, target }
}

export const BOT_FOLDER_METHODS = [
  defineMethod({
    name: 'bots.folders.list',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, context) => {
      ownerOnly(context, REFUSAL)
      return listing(context, savedFolders(context))
    }
  }),
  defineMethod({
    name: 'bots.folders.place',
    permission: 'workspace',
    share: 'not-shared',
    params: BotFoldersPlace,
    handler: async ({ botIds, folder: name, create }, context) => {
      ownerOnly(context, REFUSAL)
      const { runtime } = context
      const known = new Set(runtime.bots.list().map((bot) => bot.id))
      if (botIds.some((id) => !known.has(id))) {
        throw new InvalidArgumentError('One of those bots is gone. Nothing was changed.')
      }
      const saved = savedFolders(context)
      const { folders: before, target } =
        name === null
          ? { folders: saved, target: null }
          : targetFolder(saved, name, create === true)
      const after = withBotsPlaced(before, botIds.map(botKey), target?.id ?? null)
      if (after === null) {
        throw new InvalidArgumentError('That group is full. Nothing was changed.')
      }
      runtime.updateUIState({ botFolders: after })
      // Groups the bots left go first, so the one they join finds them free.
      const leftFirst = before.toSorted(
        (left, right) => Number(left.id === target?.id) - Number(right.id === target?.id)
      )
      for (const folder of leftFirst) {
        const bots = runtime.bots.list()
        const inFolder = (ids: readonly string[] = []) =>
          bots.filter((bot) => ids.includes(botKey(bot.id)))
        const now = after.find((entry) => entry.id === folder.id)?.botIds
        for (const { bot, teamLeadId } of botFolderTeamChanges(
          inFolder(folder.botIds),
          inFolder(now)
        )) {
          await updateBot({ botId: bot.id, updates: { teamLeadId } }, context)
        }
      }
      return listing(context, after)
    }
  })
] as const
