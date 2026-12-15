import { ipcMain } from 'electron'
import type { Store } from '../persistence/loading-store/store'
import type { CommitMessageAgentEnvironmentResolvers } from '../text-generation/execution/commit-message-agent-environment'
import { getTerminalAssistContext } from '../terminal-assist/terminal-assist-context'
import {
  cancelTerminalAssist,
  suggestTerminalCommands
} from '../terminal-assist/terminal-assist-ai'
import {
  TERMINAL_ASSIST_AI_CHANNEL,
  TERMINAL_ASSIST_CANCEL_CHANNEL,
  TERMINAL_ASSIST_CONTEXT_CHANNEL,
  type TerminalAssistAiRequest,
  type TerminalAssistAiResult,
  type TerminalAssistContext
} from '../../shared/terminal-assist/terminal-assist-types'

const MAX_INPUT = 2000
const MAX_OUTPUT = 20_000

function asStringList(value: unknown, max: number): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string').slice(-max)
    : []
}

/** NeXus terminal assist: context for instant suggestions, and the AI for smarter ones. */
export function registerTerminalAssistHandlers(
  store: Store,
  agentEnvResolvers?: CommitMessageAgentEnvironmentResolvers
): void {
  ipcMain.handle(
    TERMINAL_ASSIST_CONTEXT_CHANNEL,
    (_event, args: { cwd?: unknown }): Promise<TerminalAssistContext> =>
      getTerminalAssistContext(typeof args?.cwd === 'string' ? args.cwd : '')
  )

  ipcMain.handle(
    TERMINAL_ASSIST_AI_CHANNEL,
    (_event, args: Partial<TerminalAssistAiRequest>): Promise<TerminalAssistAiResult> => {
      if (
        typeof args?.requestId !== 'string' ||
        typeof args.input !== 'string' ||
        !args.input.trim() ||
        args.input.length > MAX_INPUT
      ) {
        return Promise.resolve({ status: 'failed', reason: 'Nothing to suggest for.' })
      }
      const git =
        args.git && typeof args.git.branch === 'string' && typeof args.git.changedFiles === 'number'
          ? { branch: args.git.branch, changedFiles: args.git.changedFiles }
          : null
      return suggestTerminalCommands(
        {
          requestId: args.requestId,
          mode: args.mode === 'ask' ? 'ask' : 'complete',
          input: args.input,
          cwd: typeof args.cwd === 'string' ? args.cwd : '',
          recentCommands: asStringList(args.recentCommands, 30),
          recentOutput:
            typeof args.recentOutput === 'string' ? args.recentOutput.slice(-MAX_OUTPUT) : '',
          git,
          projectCommands: asStringList(args.projectCommands, 40)
        },
        { getSettings: () => store.getSettings(), getAgentEnvResolvers: () => agentEnvResolvers }
      )
    }
  )

  ipcMain.handle(TERMINAL_ASSIST_CANCEL_CHANNEL, (_event, requestId: unknown) => {
    if (typeof requestId === 'string') {
      cancelTerminalAssist(requestId)
    }
  })
}
