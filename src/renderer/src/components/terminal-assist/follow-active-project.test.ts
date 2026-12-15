// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  listener: null as ((state: unknown) => void) | null
}))
vi.mock('@/store/index', () => ({
  useAppStore: {
    getState: () => mocks.state,
    subscribe: (listener: (state: unknown) => void) => {
      mocks.listener = listener
      return () => {}
    }
  }
}))

const { cornerStartDirEnv, followActiveProject, selectActiveProjectPath } =
  await import('./follow-active-project')
const { buildSilentGo } = await import('../../../../shared/terminal-assist/corner-shell-protocol')

const PATHS: Record<string, string> = { a: '/Users/d/a', b: "/Users/d/it's b" }
const stateAt = (id: string | null) => ({
  activeWorktreeId: id,
  getKnownWorktreeById: (key: string) => (PATHS[key] ? { path: PATHS[key] } : undefined)
})

describe('follow active project', () => {
  const write = vi.fn()
  const getForegroundProcess = vi.fn(async () => 'zsh')
  let osc: (data: string) => boolean

  const start = () => {
    const terminal = {
      parser: {
        registerOscHandler: (_id: number, handler: (data: string) => boolean) => {
          osc = handler
          return { dispose: () => {} }
        }
      }
    }
    followActiveProject({ terminal: terminal as never, getPtyId: () => 'pty-1' })
  }
  const switchTo = async (id: string) => {
    mocks.state = stateAt(id)
    mocks.listener?.(mocks.state)
    await vi.waitFor(() => undefined)
    await Promise.resolve()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    mocks.state = stateAt('a')
    Object.assign(window, { api: { pty: { write, getForegroundProcess } } })
  })

  it('reads the active project folder', () => {
    expect(selectActiveProjectPath(stateAt('a'))).toBe('/Users/d/a')
    expect(selectActiveProjectPath(stateAt(null))).toBeNull()
    expect(selectActiveProjectPath(stateAt('gone'))).toBeNull()
  })

  it('starts only panel terminals in the project', () => {
    expect(cornerStartDirEnv('global-floating-terminal', stateAt('a'))).toEqual({
      CORNER_START_DIR: '/Users/d/a'
    })
    expect(cornerStartDirEnv('repo::x', stateAt('a'))).toEqual({})
  })

  it('never sends anything just for opening or coming back', async () => {
    start()
    osc('listo')
    start()
    osc('listo')
    await Promise.resolve()
    expect(write).not.toHaveBeenCalled()
  })

  it('moves once, silently, when the project changes', async () => {
    start()
    osc('listo')
    await switchTo('b')
    expect(write).toHaveBeenCalledTimes(1)
    expect(write).toHaveBeenCalledWith('pty-1', "\x1b[20777~/Users/d/it's b\x07", 'launch')
  })

  it('catches up when the project changed with the panel closed', async () => {
    start()
    osc('listo')
    mocks.state = stateAt('b')
    start()
    await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1))
    start()
    await Promise.resolve()
    expect(write).toHaveBeenCalledTimes(1)
  })

  it('waits for a running command to end', async () => {
    start()
    osc('listo')
    osc('ocupado')
    await switchTo('b')
    expect(write).not.toHaveBeenCalled()
    osc('listo')
    await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1))
  })

  it('leaves alone a shell without the Corner prompt', async () => {
    start()
    await switchTo('b')
    expect(write).not.toHaveBeenCalled()
  })

  it('refuses folders that could break the message', () => {
    expect(buildSilentGo('/a\x07b')).toBeNull()
  })
})
