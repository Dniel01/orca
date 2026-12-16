import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { waitingRepliesNote } from './reply-mailbox.mts'

export const TOOL_TEXT_MAX = 18_000

export function cliResultOf(payload: unknown): unknown {
  return payload && typeof payload === 'object' && 'result' in payload
    ? (payload as { result: unknown }).result
    : payload
}

export function clipInline(value: unknown, max = 240): string {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function stringifyToolPayload(value: unknown): string {
  const text = JSON.stringify(value, null, 2)
  if (text.length <= TOOL_TEXT_MAX) {
    return text
  }
  const notice =
    '\n\n[Response truncated to 18000 characters for Grok; narrow the query or use orca_cli for raw output.]'
  const budget = TOOL_TEXT_MAX - notice.length
  return `${text.slice(0, budget)}${notice}`
}

export function toolText(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: stringifyToolPayload(value) }] }
}

export function toolFailure(error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error)
  return {
    isError: true,
    content: [{ type: 'text', text: message.slice(0, TOOL_TEXT_MAX) }]
  }
}

export function defaultSubject(text: string, subject?: string): string {
  if (subject?.trim()) {
    return subject.trim()
  }
  const words = text.trim().split(/\s+/).slice(0, 10).join(' ')
  return words.length > 120 ? `${words.slice(0, 119)}…` : words
}

export async function runTool<T>(work: () => Promise<T>): Promise<CallToolResult> {
  try {
    const result = toolText(await work())
    const note = await waitingRepliesNote().catch(() => null)
    return note ? { ...result, content: [...result.content, { type: 'text', text: note }] } : result
  } catch (error) {
    return toolFailure(error)
  }
}
