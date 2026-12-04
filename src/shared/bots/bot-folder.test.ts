import { describe, expect, it } from 'vitest'
import { withConversationPlacement, withSavedBotFolder, type BotFolder } from './bot-folder'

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
})
