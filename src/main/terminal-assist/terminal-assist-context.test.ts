import { describe, expect, it } from 'vitest'
import { parseShellHistory } from './terminal-assist-context'

describe('parseShellHistory', () => {
  it('reads zsh extended history and bash history alike', () => {
    expect(
      parseShellHistory(': 1700000000:0;git status\n: 1700000001:0;pnpm dev\nls -la\n')
    ).toEqual(['git status', 'pnpm dev', 'ls -la'])
  })

  it('skips commands that span several lines', () => {
    expect(parseShellHistory(': 1:0;echo a \\\nb\n: 2:0;pwd')).toEqual(['pwd'])
  })
})
