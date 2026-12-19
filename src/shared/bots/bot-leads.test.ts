import { describe, expect, it } from 'vitest'
import { ceoAssignments, directorBot, directorFirst, isDirectorBot } from './bot-leads'

const bot = (
  id: string,
  name: string,
  extra: { ceo?: boolean; paused?: boolean; hostId?: string } = {}
) => ({
  id,
  name,
  ...extra
})

describe('one CEO', () => {
  it('clears the other marks when one is named', () => {
    const bots = [bot('a', 'Ada', { ceo: true }), bot('b', 'Nia'), bot('c', 'Kai', { ceo: true })]
    expect(ceoAssignments(bots, 'b', true)).toEqual([
      { id: 'b', ceo: true },
      { id: 'a', ceo: false },
      { id: 'c', ceo: false }
    ])
  })

  it('removing the mark writes only that bot', () => {
    expect(ceoAssignments([bot('a', 'Ada', { ceo: true })], 'a', false)).toEqual([
      { id: 'a', ceo: false }
    ])
  })
})

describe('Arch and Dev.sr when nobody is marked', () => {
  it('uses the first active legacy name and ignores the rest', () => {
    const arch = bot('a', 'Arch')
    const bots = [bot('d', 'Dev.sr', { paused: true }), bot('b', 'Builder'), arch]
    expect(directorBot(bots)?.id).toBe('a')
    expect(isDirectorBot(arch, bots)).toBe(true)
    expect(isDirectorBot(bots[1]!, bots)).toBe(false)
  })

  it('keeps list order when both legacy names are active', () => {
    const bots = [bot('d', 'Dev.sr'), bot('a', 'Arch')]
    expect(directorBot(bots)?.id).toBe('d')
  })

  it('prefers a marked bot over the old names', () => {
    const bots = [bot('n', 'Nia', { ceo: true }), bot('a', 'Arch')]
    expect(directorBot(bots)?.id).toBe('n')
    expect(isDirectorBot(bots[1]!, bots)).toBe(false)
  })

  it('skips a legacy name that was taken off', () => {
    const bots = [bot('a', 'Arch', { ceo: false }), bot('d', 'Dev.sr')]
    expect(directorBot(bots)?.id).toBe('d')
  })

  it('keeps a paused marked CEO over an active Arch', () => {
    const bots = [bot('n', 'Nia', { ceo: true, paused: true }), bot('a', 'Arch')]
    expect(directorBot(bots)?.id).toBe('n')
  })
})

describe('directorFirst', () => {
  it('puts the fallback CEO ahead of the other leads', () => {
    const arch = bot('a', 'Arch')
    const ada = bot('d', 'Ada')
    const entries = [
      { kind: 'bot' as const, bot: ada },
      { kind: 'bot' as const, bot: arch }
    ]
    expect(directorFirst(entries, [ada, arch]).map((entry) => entry.bot.id)).toEqual(['a', 'd'])
  })

  it('puts a marked CEO ahead of Arch', () => {
    const nia = bot('n', 'Nia', { ceo: true })
    const arch = bot('a', 'Arch')
    const entries = [
      { kind: 'bot' as const, bot: arch },
      { kind: 'bot' as const, bot: nia }
    ]
    expect(directorFirst(entries, [arch, nia]).map((entry) => entry.bot.id)).toEqual(['n', 'a'])
  })
})
