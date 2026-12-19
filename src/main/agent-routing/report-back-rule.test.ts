import { expect, it } from 'vitest'
import { DIRECTOR_BOT_NAME } from '../../shared/bots/bot-leads'
import { agentRoutingRules } from './agent-routing-rules'
import { REPORT_BACK_RULE, botTeamRules } from './bot-director'

it('tells every bot and boss to answer at once and never stay silent', () => {
  expect(REPORT_BACK_RULE).toContain('Reply "received" the moment it arrives')
  expect(REPORT_BACK_RULE).toContain('progress with the percent done')
  expect(REPORT_BACK_RULE).toContain('at the end the result')
  expect(REPORT_BACK_RULE).toContain('your owner, Grok Bot, or another bot')
  expect(REPORT_BACK_RULE).toContain('tell whoever gave it at once; do not wait for them to ask')
  expect(REPORT_BACK_RULE).toContain(
    'accounts, keys, Mac permissions, publishing, spending, or deleting'
  )
  expect(REPORT_BACK_RULE).toContain('Never stay silent')
  expect(agentRoutingRules()).toContain(REPORT_BACK_RULE)

  const director = { id: 'd', name: DIRECTOR_BOT_NAME }
  const lead = { id: 'l', name: 'UI-Pro', teamLead: true as const, teamArea: 'design' }
  const member = { id: 'm', name: 'Builder', teamLeadId: 'l' }
  const roster = [director, lead, member]
  expect(botTeamRules(director, roster)).toContain(REPORT_BACK_RULE)
  expect(botTeamRules(lead, roster)).toContain(REPORT_BACK_RULE)
  expect(botTeamRules(member, roster)).toContain(REPORT_BACK_RULE)
  expect(botTeamRules({ id: 'a', name: 'Arch' }, [{ id: 'a', name: 'Arch' }])).toBe(
    REPORT_BACK_RULE
  )
})

it('chooses the bot by its craft when Dev.sr is not in the list', () => {
  const rules = agentRoutingRules()
  expect(rules).toContain(
    `When no bot named ${DIRECTOR_BOT_NAME} is in that list, choose the bot by its craft according to`
  )
  expect(rules).toContain('bot list')
  expect(rules).toContain(
    'design first, then build exactly the mockup the owner approved, then review'
  )
  expect(rules).toContain(`When ${DIRECTOR_BOT_NAME} is listed and not paused`)
})
