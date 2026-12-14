/** NeXus terminal assist: what the terminal knows about where you are, to suggest the next command. */

export type TerminalAssistSource = 'history' | 'project' | 'git' | 'ai'

export type TerminalAssistSuggestion = {
  command: string
  source: TerminalAssistSource
  /** One short line in plain words: why this command, or what it does. */
  note?: string
}

export type TerminalAssistContext = {
  cwd: string
  /** Most recent last, already de-duplicated. */
  history: string[]
  /** Commands that run this project's own scripts, e.g. `pnpm dev`. */
  projectCommands: { command: string; note: string }[]
  git: { branch: string; changedFiles: number } | null
}

export type TerminalAssistAiRequest = {
  requestId: string
  /** `complete`: finish what is typed. `ask`: the line is a request in plain words after `#`. */
  mode: 'complete' | 'ask'
  input: string
  cwd: string
  recentCommands: string[]
  /** The last screenful of output, so the AI knows what just happened (an error, a failed test). */
  recentOutput: string
  git: TerminalAssistContext['git']
  projectCommands: string[]
}

export type TerminalAssistAiResult =
  | { status: 'ok'; suggestions: TerminalAssistSuggestion[]; agentLabel: string }
  | { status: 'failed'; reason: string }
  | { status: 'canceled' }
  | { status: 'timed-out' }

export const TERMINAL_ASSIST_CONTEXT_CHANNEL = 'terminalAssist:context'
export const TERMINAL_ASSIST_AI_CHANNEL = 'terminalAssist:ai'
export const TERMINAL_ASSIST_CANCEL_CHANNEL = 'terminalAssist:cancel'
