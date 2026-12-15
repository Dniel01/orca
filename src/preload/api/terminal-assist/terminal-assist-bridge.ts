import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import {
  TERMINAL_ASSIST_AI_CHANNEL,
  TERMINAL_ASSIST_CANCEL_CHANNEL,
  TERMINAL_ASSIST_CONTEXT_CHANNEL,
  type TerminalAssistAiRequest,
  type TerminalAssistAiResult,
  type TerminalAssistContext
} from '../../../shared/terminal-assist/terminal-assist-types'

export const terminalAssistApi = {
  getContext: (cwd: string): Promise<TerminalAssistContext> =>
    ipcRenderer.invoke(TERMINAL_ASSIST_CONTEXT_CHANNEL, { cwd }),
  suggest: (request: TerminalAssistAiRequest): Promise<TerminalAssistAiResult> =>
    ipcRenderer.invoke(TERMINAL_ASSIST_AI_CHANNEL, request),
  cancel: (requestId: string): Promise<void> =>
    ipcRenderer.invoke(TERMINAL_ASSIST_CANCEL_CHANNEL, requestId)
} satisfies PreloadApi['terminalAssist']
