import type { TerminalAssistAiRequest, TerminalAssistSuggestion } from './terminal-assist-types'

const MAX_OUTPUT_CHARS = 3000
const MAX_RECENT = 15

/** The whole task for the AI: short, so a small fast model answers in a second or two. */
export function buildTerminalAssistPrompt(
  request: TerminalAssistAiRequest,
  platform: string
): string {
  const lines: string[] = [
    'You suggest shell commands for a developer working in a terminal.',
    `Shell platform: ${platform}. Current folder: ${request.cwd || 'unknown'}.`
  ]
  if (request.git) {
    lines.push(
      `Git branch: ${request.git.branch}; files changed and not committed: ${request.git.changedFiles}.`
    )
  }
  if (request.projectCommands.length) {
    lines.push(`This project's scripts: ${request.projectCommands.slice(0, 20).join(' | ')}`)
  }
  if (request.recentCommands.length) {
    lines.push('Commands run just before, oldest first:')
    for (const command of request.recentCommands.slice(-MAX_RECENT)) {
      lines.push(`  ${command}`)
    }
  }
  const output = request.recentOutput.trim().slice(-MAX_OUTPUT_CHARS)
  if (output) {
    lines.push('Last output on screen:', '<<<', output, '>>>')
  }
  if (request.mode === 'ask') {
    lines.push(
      `The developer asks, in plain words: "${request.input}"`,
      'Give the command or commands that do it. If it takes several steps, give each step as its own line, in order.'
    )
  } else {
    lines.push(
      `The developer has typed so far: "${request.input}"`,
      'Give up to 3 full commands they most likely want, each starting with exactly what they typed when that makes sense.'
    )
  }
  lines.push(
    'Never suggest anything that deletes data, force-pushes, or rewrites history unless they asked for exactly that.',
    'Answer ONLY with lines in this form, nothing else:',
    'command<TAB>a short note in Spanish (tú, neutral), max 8 words, no jargon',
    'No markdown, no numbering, no backticks.'
  )
  return lines.join('\n')
}

/** Reads the AI's lines back; anything that doesn't look like a command is dropped. */
export function parseTerminalAssistAnswer(raw: string, limit = 4): TerminalAssistSuggestion[] {
  const suggestions: TerminalAssistSuggestion[] = []
  const seen = new Set<string>()
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine
      .replace(/^\s*(?:[-*]|\d+[.)])\s+/, '')
      .replace(/^`+|`+$/g, '')
      .trimEnd()
    if (!line.trim() || line.startsWith('```')) {
      continue
    }
    const [commandPart, ...noteParts] = line.split('\t')
    const command = commandPart.replace(/`/g, '').trim()
    // A command has no line breaks and isn't a sentence ending in a period.
    if (!command || command.length > 400 || /[.:]$/.test(command)) {
      continue
    }
    if (seen.has(command)) {
      continue
    }
    seen.add(command)
    const note = noteParts.join(' ').trim()
    suggestions.push({ command, source: 'ai', ...(note ? { note } : {}) })
    if (suggestions.length >= limit) {
      break
    }
  }
  return suggestions
}
