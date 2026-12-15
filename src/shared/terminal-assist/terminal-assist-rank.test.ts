import { describe, expect, it } from 'vitest'
import { completionTail, rankLocalSuggestions } from './terminal-assist-rank'
import { parseTerminalAssistAnswer } from './terminal-assist-prompt'
import type { TerminalAssistContext } from './terminal-assist-types'

const context: TerminalAssistContext = {
  cwd: '/p',
  history: ['git status', 'pnpm test', 'pnpm dev', 'pnpm test src/a.test.ts', 'pnpm test'],
  projectCommands: [{ command: 'pnpm typecheck', note: 'script del proyecto' }],
  git: { branch: 'feature/x', changedFiles: 2 }
}

describe('rankLocalSuggestions', () => {
  it('puts recent, frequent history that starts with the typed text first', () => {
    const list = rankLocalSuggestions('pnpm t', context)
    expect(list[0].command).toBe('pnpm test')
    expect(list.map((item) => item.command)).toContain('pnpm typecheck')
  })

  it('offers pushing the current branch', () => {
    const list = rankLocalSuggestions('git pu', context)
    expect(list.map((item) => item.command)).toContain('git push -u origin feature/x')
  })

  it('shows nothing for an empty line and never repeats the typed text', () => {
    expect(rankLocalSuggestions('  ', context)).toEqual([])
    expect(rankLocalSuggestions('pnpm test', context).map((item) => item.command)).not.toContain(
      'pnpm test'
    )
  })
})

describe('completionTail', () => {
  it('appends only what is missing', () => {
    expect(completionTail('pnpm te', 'pnpm test')).toBe('st')
    expect(completionTail('npm te', 'pnpm test')).toBeNull()
  })
})

describe('parseTerminalAssistAnswer', () => {
  it('reads command and note lines and drops prose and fences', () => {
    const raw = '```\n1. git add -A\tmarcar todo\n- `git push`\tsubir\nHere is what to do:\n```'
    expect(parseTerminalAssistAnswer(raw)).toEqual([
      { command: 'git add -A', source: 'ai', note: 'marcar todo' },
      { command: 'git push', source: 'ai', note: 'subir' }
    ])
  })
})
