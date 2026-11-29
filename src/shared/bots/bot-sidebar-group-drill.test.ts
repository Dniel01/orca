import { describe, expect, it } from 'vitest'
import type { BotSidebarEntry } from './bot-sidebar-entries'
import {
  botGroupDrillEmptyKind,
  botGroupShowsRoundtable,
  filterBotSidebarEntriesForGroupDrill
} from './bot-sidebar-group-drill'

type Entry = BotSidebarEntry<{ id: string; paused: boolean }, { id: string }, { id: string }>

const entries: Entry[] = [
  { kind: 'bot', id: 'b1', bot: { id: 'b1', paused: false }, home: { id: 'h1' } },
  { kind: 'group', id: 'g1', group: { id: 'g1' }, home: { id: 'hg' } },
  { kind: 'bot', id: 'b2', bot: { id: 'b2', paused: true }, home: { id: 'h2' } },
  { kind: 'bot', id: 'b3', bot: { id: 'b3', paused: false }, home: { id: 'h3' } }
]

describe('filterBotSidebarEntriesForGroupDrill', () => {
  it('keeps only member bots in full-list order', () => {
    expect(filterBotSidebarEntriesForGroupDrill(entries, ['b3', 'b1']).map((e) => e.id)).toEqual([
      'b1',
      'b3'
    ])
  })
})

describe('botGroupShowsRoundtable', () => {
  it('hides below two members and shows from two', () => {
    expect(botGroupShowsRoundtable(0)).toBe(false)
    expect(botGroupShowsRoundtable(1)).toBe(false)
    expect(botGroupShowsRoundtable(2)).toBe(true)
  })
})

describe('botGroupDrillEmptyKind', () => {
  it('returns null while members are visible', () => {
    expect(botGroupDrillEmptyKind(['b1'], 1, false, entries)).toBeNull()
  })

  it('returns pausedHidden when every member is paused and hidden', () => {
    expect(botGroupDrillEmptyKind(['b2'], 0, true, entries)).toBe('pausedHidden')
  })

  it('returns empty with no members', () => {
    expect(botGroupDrillEmptyKind([], 0, false, entries)).toBe('empty')
  })
})
