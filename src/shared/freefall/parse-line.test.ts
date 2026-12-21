import { describe, expect, it } from 'vitest'
import { parseFreefallLine, parseFreefallOpenSettings, parseFreefallTurnOff } from './parse-line'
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

  it('reads the decision time and drops a bad one', () => {
    expect(parseFreefallLine(status())?.lastDecisionMs).toBeNull()
    expect(parseFreefallLine(status({ lastDecisionMs: 300 }))?.lastDecisionMs).toBe(300)
    expect(parseFreefallLine(status({ lastDecisionMs: -1 }))).toBeNull()
  })

  it('reads the correction time and drops a bad one', () => {
    expect(parseFreefallLine(status())?.lastCorrectionMs).toBeNull()
    expect(parseFreefallLine(status({ lastCorrectionMs: 12 }))?.lastCorrectionMs).toBe(12)
    expect(parseFreefallLine(status({ lastCorrectionMs: -1 }))).toBeNull()
  })

  it('does not keep a key that was stuffed into a status line', () => {
    const key = 'ff-test-key-not-real'
    const raw = JSON.parse(status({ lastDecisionMs: 300 })) as Record<string, unknown>
    raw.jevKey = key
    const parsed = parseFreefallLine(JSON.stringify(raw))
    expect(parsed?.lastDecisionMs).toBe(300)
    expect(JSON.stringify(parsed)).not.toContain(key)
  })

  it('discards malformed lines', () => {
    expect(parseFreefallLine('')).toBeNull()
    expect(parseFreefallLine('not json')).toBeNull()
    expect(parseFreefallLine('{')).toBeNull()
    expect(parseFreefallLine('{"type":"status"}')).toBeNull()
    expect(parseFreefallLine(status({ phase: 'nope' as FreefallStatus['phase'] }))).toBeNull()
    expect(parseFreefallLine(status({ problem: { code: 'x', message: 1 } as never }))).toBeNull()
    expect(parseFreefallLine('{"type":"ask","text":"hello"}')).toBeNull()
    expect(
      parseFreefallLine('{"type":"openSettings","pane":"freefall","section":"freefall-shortcuts"}')
    ).toBeNull()
  })

  it('opens Ghost shortcuts only for that one line', () => {
    expect(
      parseFreefallOpenSettings(
        '{"type":"openSettings","pane":"freefall","section":"freefall-shortcuts"}'
      )
    ).toBe('shortcuts')
    expect(
      parseFreefallOpenSettings('{"type":"openSettings","pane":"freefall","section":"freefall"}')
    ).toBe('ghost')
    expect(parseFreefallOpenSettings('{"type":"ask","text":"hello"}')).toBeNull()
    expect(parseFreefallOpenSettings(status())).toBeNull()
    expect(parseFreefallOpenSettings('{"type":"openSettings","pane":"freefall"}')).toBeNull()
  })

  it('turns Ghost off only for that one line', () => {
    expect(parseFreefallTurnOff('{"type":"turnOff"}')).toBe(true)
    expect(parseFreefallTurnOff('{"type":"quit"}')).toBe(false)
    expect(
      parseFreefallTurnOff('{"type":"openSettings","pane":"freefall","section":"freefall"}')
    ).toBe(false)
    expect(parseFreefallTurnOff('not json')).toBe(false)
  })
})
