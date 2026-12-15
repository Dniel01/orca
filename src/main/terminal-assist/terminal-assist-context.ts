import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { TerminalAssistContext } from '../../shared/terminal-assist/terminal-assist-types'

const HISTORY_LINES = 2000
const CACHE_MS = 4000
const cache = new Map<string, { at: number; value: Promise<TerminalAssistContext> }>()

/** zsh's extended history writes `: 1700000000:0;command`; bash writes the bare line. */
export function parseShellHistory(text: string): string[] {
  const commands: string[] = []
  let pending = ''
  for (const rawLine of text.split('\n')) {
    let line = pending ? `${pending}\n${rawLine}` : rawLine
    // A trailing backslash continues the command on the next line.
    if (line.endsWith('\\')) {
      pending = line.slice(0, -1)
      continue
    }
    pending = ''
    line = line.replace(/^: \d+:\d+;/, '').trim()
    if (line && !line.includes('\n') && line.length <= 500) {
      commands.push(line)
    }
  }
  return commands
}

async function readShellHistory(): Promise<string[]> {
  const home = homedir()
  const files = [
    process.env.HISTFILE,
    join(home, '.zsh_history'),
    join(home, '.bash_history')
  ].filter((file): file is string => Boolean(file && existsSync(file)))
  for (const file of files) {
    try {
      // zsh history can hold bytes that aren't valid UTF-8; latin1 never throws.
      const text = await readFile(file, 'latin1')
      const lines = parseShellHistory(text)
      if (lines.length) {
        return lines.slice(-HISTORY_LINES)
      }
    } catch {
      // Unreadable history: suggestions still come from the project and git.
    }
  }
  return []
}

function packageRunner(cwd: string): string {
  if (existsSync(join(cwd, 'pnpm-lock.yaml'))) {
    return 'pnpm'
  }
  if (existsSync(join(cwd, 'yarn.lock'))) {
    return 'yarn'
  }
  if (existsSync(join(cwd, 'bun.lockb')) || existsSync(join(cwd, 'bun.lock'))) {
    return 'bun'
  }
  return 'npm run'
}

async function readProjectCommands(cwd: string): Promise<TerminalAssistContext['projectCommands']> {
  const commands: TerminalAssistContext['projectCommands'] = []
  try {
    const pkg = JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>
    }
    const runner = packageRunner(cwd)
    for (const name of Object.keys(pkg.scripts ?? {}).slice(0, 60)) {
      commands.push({ command: `${runner} ${name}`, note: 'script del proyecto' })
    }
    commands.push({
      command: runner === 'npm run' ? 'npm install' : `${runner} install`,
      note: 'instalar dependencias'
    })
  } catch {
    // No package.json here.
  }
  try {
    const makefile = await readFile(join(cwd, 'Makefile'), 'utf8')
    for (const match of makefile.matchAll(/^([A-Za-z0-9_.-]+):(?!=)/gm)) {
      commands.push({ command: `make ${match[1]}`, note: 'tarea del Makefile' })
    }
  } catch {
    // No Makefile here.
  }
  return commands
}

function runGit(cwd: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile('git', args, { cwd, timeout: 1500, maxBuffer: 1024 * 1024 }, (error, stdout) =>
      resolve(error ? null : stdout)
    )
  })
}

async function readGit(cwd: string): Promise<TerminalAssistContext['git']> {
  const branch = (await runGit(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']))?.trim()
  if (!branch) {
    return null
  }
  const status = await runGit(cwd, ['status', '--porcelain'])
  return { branch, changedFiles: status ? status.split('\n').filter(Boolean).length : 0 }
}

async function gather(cwd: string): Promise<TerminalAssistContext> {
  const usable = cwd && existsSync(cwd) ? cwd : ''
  const [history, projectCommands, git] = await Promise.all([
    readShellHistory(),
    usable ? readProjectCommands(usable) : Promise.resolve([]),
    usable ? readGit(usable) : Promise.resolve(null)
  ])
  return { cwd: usable, history, projectCommands, git }
}

/** Context is asked for once per new prompt line; a short cache covers quick bursts. */
export function getTerminalAssistContext(cwd: string): Promise<TerminalAssistContext> {
  const hit = cache.get(cwd)
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return hit.value
  }
  const value = gather(cwd)
  cache.set(cwd, { at: Date.now(), value })
  if (cache.size > 32) {
    cache.delete(cache.keys().next().value as string)
  }
  return value
}
