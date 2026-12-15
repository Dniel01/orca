import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyCornerTerminalShellEnv } from './corner-terminal-shell-env'

describe.skipIf(process.platform === 'win32')('applyCornerTerminalShellEnv', () => {
  let userDataPath: string
  beforeEach(() => {
    userDataPath = mkdtempSync(join(tmpdir(), 'corner-shell-'))
  })
  afterEach(() => rmSync(userDataPath, { recursive: true, force: true }))
  const apply = (worktreeId: string, shell = '/bin/zsh') => {
    const env: Record<string, string> = {}
    applyCornerTerminalShellEnv(env, { worktreeId, shell, userDataPath, hostEnv: {} })
    return env
  }

  it("gives the panel terminal Corner's prompt and still loads the user's files", () => {
    const { ZDOTDIR } = apply('global-floating-terminal')
    const rc = readFileSync(join(ZDOTDIR, '.zshrc'), 'utf8')
    expect(rc).toContain('source -- "${ZDOTDIR:-$HOME}/.zshrc"')
    expect(rc).toContain('❯')
  })

  it('leaves other terminals and other shells alone', () => {
    expect(apply('repo::/x')).toEqual({})
    expect(apply('global-floating-terminal', '/bin/bash')).toEqual({})
  })
})
