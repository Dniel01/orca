import { describe, expect, it } from 'vitest'
import { liftPinnedBots, normalizePinnedBotIds } from './bot-pin'

const row = (kind: 'bot' | 'group', id: string) => ({ kind, id })

describe('liftPinnedBots', () => {
  it('keeps pinned bots above the list, newest pin first, and leaves the rest in order', () => {
    const entries = [
      row('bot', 'local/a'),
      row('group', 'local/g'),
      row('bot', 'local/b'),
      row('bot', 'local/c')
    ]
    expect(liftPinnedBots(entries, ['local/c', 'local/a']).map((entry) => entry.id)).toEqual([
      'local/c',
      'local/a',
      'local/g',
      'local/b'
    ])
  })

  it('drops a saved pin that is not a host-keyed bot id', () => {
    expect(normalizePinnedBotIds(['local/a', 'bare', 'local/a', 4, 'ssh:vm/b'])).toEqual([
      'local/a',
      'ssh:vm/b'
    ])
  })
})
