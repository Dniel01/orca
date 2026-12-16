import { expect, it } from 'vitest'
import { isOutsideSenderAddress, outsideCallerAddress } from './outside-sender-address'
import { selfNamedSenderName } from './sender-address-name'

it('gives each Claude conversation its own mailbox, and the connector the one it names', () => {
  const claude = { CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: '1A2B3C4D-0000-4000-8000-000000000000' }
  expect(outsideCallerAddress(claude)).toBe('outside:claude-1a2b3c4d')
  expect(outsideCallerAddress({ ...claude, ORCA_OUTSIDE_CALLER: 'grok' })).toBe('outside:grok')
  expect(outsideCallerAddress({ CLAUDE_CODE_SESSION_ID: 'x' })).toBeUndefined()
  expect(outsideCallerAddress({ ORCA_OUTSIDE_CALLER: 'term_1 --to' })).toBeUndefined()
})

it('reads as the agent it names, and never matches another address', () => {
  expect(selfNamedSenderName('outside:claude-1a2b3c4d')).toBe('Claude')
  expect(selfNamedSenderName('outside:grok')).toBe('Grok')
  expect(isOutsideSenderAddress('term_16cf94c6')).toBe(false)
  expect(isOutsideSenderAddress('outside:')).toBe(false)
})
