import { describe, expect, it } from 'vitest'
import {
  botFolderListedBots,
  normalizeBotFolders,
  withBotFolderBotOrder,
  withBotFolderOrder,
  withConversationPlacement,
  withSavedBotFolder,
  type BotFolder
} from './bot-folder'

const folder = (id: string, botIds: string[], conversationIds: string[] = []): BotFolder => ({
  id,
  name: id,
  botIds,
  conversationIds
})

describe('bot folders', () => {
  it('keeps a bot and a conversation in the folder that saved them last', () => {
    const saved = withSavedBotFolder(
      [folder('code', ['local/a'], ['local/room'])],
      folder('marketing', ['local/a'], ['local/room'])
    )
    expect(saved.find((item) => item.id === 'code')).toMatchObject({
      botIds: [],
      conversationIds: []
    })
    expect(saved.find((item) => item.id === 'marketing')).toMatchObject({
      botIds: ['local/a'],
      conversationIds: ['local/room']
    })
  })

  it('puts a group conversation in one folder, or in none', () => {
    const placed = withConversationPlacement(
      [folder('code', [], ['local/room']), folder('marketing', [], [])],
      'local/room',
      'marketing'
    )
    expect(placed.map((item) => item.conversationIds)).toEqual([[], ['local/room']])
    expect(
      withConversationPlacement(placed, 'local/room', null).map((item) => item.conversationIds)
    ).toEqual([[], []])
  })

  it('keeps the order its owner dragged, folders and bots, through a save and a load', () => {
    const folders = [folder('code', ['local/a', 'local/b', 'off/c']), folder('media', [])]
    const moved = withBotFolderBotOrder(
      withBotFolderOrder(folders, ['media', 'code']),
      'code',
      // The bot of a computer that is off was not on screen: it stays in the folder, last.
      ['local/b', 'local/a']
    )
    const loaded = normalizeBotFolders(JSON.parse(JSON.stringify(moved)))
    expect(loaded.map((item) => item.id)).toEqual(['media', 'code'])
    expect(loaded[1]).toMatchObject({
      botIds: ['local/b', 'local/a', 'off/c'],
      arranged: true
    })
  })

  it('lists a folder as Sort says: dragged order as it is, else its lead first', () => {
    const bots = new Map(
      ['ada', 'bo', 'cy'].map((name) => [
        `local/${name}`,
        { id: `local/${name}`, bot: { name, teamLead: name === 'cy' } }
      ])
    )
    const names = (item: BotFolder, sortBy: 'manual' | 'name'): string[] =>
      botFolderListedBots(item, bots, sortBy, ['local/ada', 'local/bo', 'local/cy']).map(
        ({ bot }) => bot.name
      )
    const saved = folder('code', ['local/bo', 'local/cy', 'local/ada'])
    expect(names(saved, 'manual')).toEqual(['cy', 'bo', 'ada'])
    expect(names({ ...saved, arranged: true }, 'manual')).toEqual(['bo', 'cy', 'ada'])
    expect(names({ ...saved, arranged: true }, 'name')).toEqual(['cy', 'ada', 'bo'])
  })
})
