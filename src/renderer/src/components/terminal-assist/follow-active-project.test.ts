import { describe, expect, it, vi } from 'vitest'

vi.mock('@/store/index', () => ({
  useAppStore: { getState: () => ({}), subscribe: () => () => {} }
}))

const { buildCdLine, selectActiveProjectPath, shellQuote } = await import('./follow-active-project')

describe('follow active project', () => {
  it('reads the active project folder', () => {
    const state = {
      activeWorktreeId: 'w1',
      getKnownWorktreeById: (id: string) =>
        id === 'w1' ? { path: '/Users/d/enigma-app' } : undefined
    }
    expect(selectActiveProjectPath(state)).toBe('/Users/d/enigma-app')
    expect(selectActiveProjectPath({ ...state, activeWorktreeId: null })).toBeNull()
    expect(selectActiveProjectPath({ ...state, activeWorktreeId: 'gone' })).toBeNull()
  })

  it('quotes folders with spaces and apostrophes', () => {
    expect(shellQuote("/a b/it's")).toBe("'/a b/it'\\''s'")
  })

  it('types a cd line kept out of history and pressed once', () => {
    expect(buildCdLine('/x y')).toBe(" cd -- '/x y'\r")
  })
})
