import { getRequiredStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'

const GHOST_ASK_TIMEOUT_MS = 125_000

function callerOf(flags: Map<string, string | boolean>): 'claude' | 'grok' {
  const caller = getRequiredStringFlag(flags, 'caller')
  if (caller === 'claude' || caller === 'grok') {
    return caller
  }
  throw new RuntimeClientError('invalid_argument', '--caller must be claude or grok')
}

function formatGhost(value: unknown): string {
  if (!value || typeof value !== 'object') {
    return ''
  }
  if ('quePaso' in value && typeof value.quePaso === 'string') {
    return value.quePaso
  }
  if ('listo' in value && 'encendido' in value) {
    const row = value as { listo: boolean; encendido: boolean }
    if (row.listo) {
      return 'Ghost está listo.'
    }
    return row.encendido ? 'Ghost está encendido.' : 'Ghost está apagado.'
  }
  return ''
}

export const GHOST_HANDLERS: Record<string, CommandHandler> = {
  'ghost status': async ({ client, json }) => {
    const result = await client.call('freefall.ghostStatus')
    printResult(result, json, formatGhost)
  },
  'ghost ask': async ({ client, json, flags }) => {
    const text = getRequiredStringFlag(flags, 'text')
    const caller = callerOf(flags)
    const result = await client.call(
      'freefall.ghostAsk',
      { text, caller },
      { timeoutMs: GHOST_ASK_TIMEOUT_MS }
    )
    printResult(result, json, formatGhost)
  }
}
