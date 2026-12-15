import type { TerminalAssistContext, TerminalAssistSuggestion } from './terminal-assist-types'

const COMMON_COMMANDS: { command: string; note: string }[] = [
  { command: 'git status', note: 'qué cambió' },
  { command: 'git pull', note: 'traer lo último' },
  { command: 'git push', note: 'subir tus cambios' },
  { command: 'git diff', note: 'ver los cambios' },
  { command: 'git log --oneline -15', note: 'últimos cambios guardados' },
  { command: 'git switch -', note: 'volver a la rama anterior' },
  { command: 'git stash push -u -m ""', note: 'apartar cambios' },
  { command: 'ls -la', note: 'ver archivos' },
  { command: 'cd ..', note: 'subir una carpeta' },
  { command: 'clear', note: 'limpiar la pantalla' }
]

type Candidate = TerminalAssistSuggestion & { score: number }

/** Lower is better: 0 = starts with what you typed, 1 = a word starts with it, 2 = contains it. */
function matchRank(candidate: string, typed: string): number | null {
  const c = candidate.toLowerCase()
  const t = typed.toLowerCase()
  if (c.startsWith(t)) {
    return 0
  }
  if (c.split(/\s+/).some((word) => word.startsWith(t.trim()))) {
    return 1
  }
  return c.includes(t.trim()) ? 2 : null
}

/**
 * Instant suggestions from what is on this computer: shell history, the project's scripts and git.
 * Runs on every keystroke, so it never waits on anything.
 */
export function rankLocalSuggestions(
  typed: string,
  context: TerminalAssistContext | null,
  limit = 6
): TerminalAssistSuggestion[] {
  if (!typed.trim()) {
    return []
  }
  const byCommand = new Map<string, Candidate>()
  const add = (candidate: Candidate): void => {
    if (candidate.command === typed) {
      return
    }
    const existing = byCommand.get(candidate.command)
    if (!existing || existing.score > candidate.score) {
      byCommand.set(candidate.command, candidate)
    }
  }

  const history = context?.history ?? []
  // Recent history counts most; the same command run often counts more.
  const counts = new Map<string, number>()
  for (const line of history) {
    counts.set(line, (counts.get(line) ?? 0) + 1)
  }
  for (let index = history.length - 1; index >= 0; index--) {
    const command = history[index]
    const rank = matchRank(command, typed)
    if (rank === null) {
      continue
    }
    const age = history.length - 1 - index
    const frequency = counts.get(command) ?? 1
    add({
      command,
      source: 'history',
      score: rank * 100 + Math.min(age, 400) / 8 - Math.min(frequency, 20)
    })
  }

  for (const project of context?.projectCommands ?? []) {
    const rank = matchRank(project.command, typed)
    if (rank !== null) {
      add({
        command: project.command,
        source: 'project',
        note: project.note,
        score: rank * 100 + 5
      })
    }
  }

  const branch = context?.git?.branch
  const gitCommands = branch
    ? [...COMMON_COMMANDS, { command: `git push -u origin ${branch}`, note: 'subir esta rama' }]
    : COMMON_COMMANDS
  for (const common of gitCommands) {
    const rank = matchRank(common.command, typed)
    if (rank !== null) {
      add({
        command: common.command,
        source: common.command.startsWith('git') ? 'git' : 'project',
        note: common.note,
        score: rank * 100 + 30
      })
    }
  }

  return [...byCommand.values()]
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ score: _score, ...suggestion }) => suggestion)
}

/** What to type after the current line to reach the suggestion, or null when it must be retyped whole. */
export function completionTail(typed: string, command: string): string | null {
  return command.startsWith(typed) ? command.slice(typed.length) : null
}
