import { describe, expect, it } from 'vitest'
import { botGroupMissing, botGroupPickOrder, botGroupUnchanged } from './bot-group-pick'

describe('botGroupMissing', () => {
  it('asks for one bot when creating with none picked', () => {
    expect(botGroupMissing(0, '', false)).toBe('pickOne')
  })

  it('allows creating with one bot and a name', () => {
    expect(botGroupMissing(1, 'Pair', false)).toBe(null)
  })

  it('asks for a name when enough bots are picked', () => {
    expect(botGroupMissing(1, '  ', false)).toBe('nameIt')
  })

  it('asks for one bot when editing down to none', () => {
    expect(botGroupMissing(0, 'Solo', true)).toBe('pickOne')
  })
})

describe('botGroupPickOrder', () => {
  it('keeps saved picks in order then appends new ones', () => {
    expect(botGroupPickOrder(['a', 'b'], ['b', 'c'])).toEqual(['b', 'c'])
  })
})

describe('botGroupUnchanged', () => {
  it('detects identical name and members', () => {
    expect(botGroupUnchanged({ name: 'Trio', botIds: ['a', 'b'] }, 'Trio', ['a', 'b'])).toBe(true)
  })
})
