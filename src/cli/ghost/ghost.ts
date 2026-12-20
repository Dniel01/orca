import { unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'

const GHOST_ASK_TIMEOUT_MS = 125_000
const GHOST_NOW_TIMEOUT_MS = 15_000
// Same file the HTTP bridge writes. Deleting it makes Claude ask for a code again.
const CLAUDE_OAUTH_FILE = `${homedir()}/.config/nexus-grok/claude-oauth.json`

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
  if (
    'id' in value &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    'avance' in value &&
    typeof value.avance === 'number' &&
    'quePaso' in value &&
    typeof value.quePaso === 'string'
  ) {
    return `${value.quePaso} ${value.id}. ${value.avance}%.`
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
    if (flags.get('detach') === true) {
      const result = await client.call(
        'freefall.ghostEncargar',
        { text, caller },
        { timeoutMs: GHOST_NOW_TIMEOUT_MS }
      )
      printResult(result, json, formatGhost)
      return
    }
    const result = await client.call(
      'freefall.ghostAsk',
      { text, caller },
      { timeoutMs: GHOST_ASK_TIMEOUT_MS }
    )
    printResult(result, json, formatGhost)
  },
  'ghost order': async ({ client, json, flags }) => {
    const id = getOptionalStringFlag(flags, 'id')
    const result = await client.call('freefall.ghostOrder', id ? { id } : {}, {
      timeoutMs: GHOST_NOW_TIMEOUT_MS
    })
    printResult(result, json, formatGhost)
  },
  'ghost stop': async ({ client, json, flags }) => {
    const id = getOptionalStringFlag(flags, 'id')
    const result = await client.call('freefall.ghostStop', id ? { id } : {}, {
      timeoutMs: GHOST_NOW_TIMEOUT_MS
    })
    printResult(result, json, formatGhost)
  },
  'ghost claude-revoke': async ({ json }) => {
    try {
      unlinkSync(CLAUDE_OAUTH_FILE)
    } catch {
      // Already gone: the next use asks for a code again.
    }
    const body = { revocado: true }
    if (json) {
      console.log(JSON.stringify(body))
      return
    }
    console.log('Acceso de Claude cortado.')
  }
}
