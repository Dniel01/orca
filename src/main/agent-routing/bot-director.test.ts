import { describe, expect, it } from 'vitest'
import { agentRoutingRules } from './agent-routing-rules'
import { REPORT_BACK_RULE, botTeamRules } from './bot-director'

describe('CEO rules', () => {
  it('speaks as the CEO of every area and always answers', () => {
    const rules = botTeamRules(
      { id: 'a', name: 'Arch', ceo: true },
      [{ id: 'a', name: 'Arch', ceo: true }]
    )
    expect(rules).toContain('You are the CEO')
    expect(rules).not.toContain('UI-Pro')
    expect(rules).toContain('percent')
    expect(REPORT_BACK_RULE).toContain('Never go silent')
  })

  it('does not tell the others that a paused CEO is directing them', () => {
    const rules = botTeamRules(
      { id: 'b', name: 'Builder' },
      [
        { id: 'n', name: 'Nia', ceo: true, paused: true },
        { id: 'b', name: 'Builder' },
        { id: 'a', name: 'Arch' }
      ]
    )
    expect(rules).toBe(REPORT_BACK_RULE)
    expect(rules).not.toContain('Nia')
  })

  it('names the CEO from the list, not a fixed bot', () => {
    const rules = agentRoutingRules()
    expect(rules).not.toContain('Dev.sr')
    expect(rules).toContain('CEO')
    expect(rules).not.toContain('UI-Pro')
  })
})
