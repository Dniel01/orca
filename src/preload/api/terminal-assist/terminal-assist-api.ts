import type {
  TerminalAssistAiRequest,
  TerminalAssistAiResult,
  TerminalAssistContext
} from '../../../shared/terminal-assist/terminal-assist-types'

/** NeXus terminal assist: suggestions for the next command. */
export type TerminalAssistApi = {
  getContext: (cwd: string) => Promise<TerminalAssistContext>
  suggest: (request: TerminalAssistAiRequest) => Promise<TerminalAssistAiResult>
  cancel: (requestId: string) => Promise<void>
}
