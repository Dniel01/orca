import { describe, expect, it } from 'vitest'
import { parseFreefallLine } from './parse-line'
import type { FreefallStatus } from './types'

function status(overrides: Partial<FreefallStatus> = {}): string {
  return JSON.stringify({
    type: 'status',
    phase: 'ready',
    activity: 'idle',
    problem: null,
    requiredRecipients: [],
    permissions: {
      screen: 'granted',
      accessibility: 'granted',
      microphone: 'granted',
      speech: 'granted'
    },
    shortcutTaken: false,
    lastResponseMs: null,
    lastModelMs: null,
    apps: [],
    engineVersion: '1',
    ...overrides
  })
}

describe('parseFreefallLine', () => {
  it('keeps a well formed status line', () => {
    const parsed = parseFreefallLine(status({ phase: 'working', lastResponseMs: 900 }))
    expect(parsed?.phase).toBe('working')
    expect(parsed?.lastResponseMs).toBe(900)
  })

  it('discards malformed lines', () => {
    expect(parseFreefallLine('')).toBeNull()
    expect(parseFreefallLine('not json')).toBeNull()
    expect(parseFreefallLine('{')).toBeNull()
    expect(parseFreefallLine('{"type":"status"}')).toBeNull()
    expect(parseFreefallLine(status({ phase: 'nope' as FreefallStatus['phase'] }))).toBeNull()
    expect(parseFreefallLine(status({ problem: { code: 'x', message: 1 } as never }))).toBeNull()
    expect(parseFreefallLine('{"type":"ask","text":"hello"}')).toBeNull()
  })
})
