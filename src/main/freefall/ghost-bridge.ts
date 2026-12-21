import { GHOST_NO_KEY, type GhostCallerName } from '../../shared/freefall/ghost-caller'
import type { FreefallMode, FreefallPermissions, FreefallPhase } from '../../shared/freefall/types'

export { GHOST_NO_KEY, bridgeHasKey, ghostCaller } from '../../shared/freefall/ghost-caller'

/** Same list as RemoteOrder in the helper. A hit waits for Dani; it never runs. */
const DELICATE = new Set([
  'borrar',
  'borra',
  'borre',
  'borren',
  'borralo',
  'borrala',
  'eliminar',
  'elimina',
  'eliminarlos',
  'enviar',
  'envia',
  'envie',
  'envialo',
  'enviala',
  'manda',
  'mandar',
  'mandalo',
  'mandala',
  'pagar',
  'paga',
  'pague',
  'paguen',
  'pago',
  'pagos',
  'comprar',
  'compra',
  'compre',
  'compralo',
  'comprala',
  'publicar',
  'publica',
  'publique',
  'publicalo',
  'publicala',
  'delete',
  'erase',
  'send',
  'pay',
  'buy',
  'purchase',
  'publish'
])

const MODE_LABEL: Record<FreefallMode, string> = {
  background: 'en segundo plano',
  drive: 'con mi ratón',
  guide: 'solo guiarme',
  'dry-run': 'solo enseñar'
}

const PERMISSION_LABEL: Record<keyof FreefallPermissions, string> = {
  screen: 'pantalla',
  accessibility: 'accesibilidad',
  microphone: 'micrófono',
  speech: 'voz'
}

export const GHOST_REMOTE_OFF = 'Ghost no acepta órdenes de fuera; actívalo en Ajustes'
export const GHOST_WAITING = 'esperando a Dani'

export type GhostCaller = GhostCallerName

export type GhostHelperStatus = {
  phase: FreefallPhase
  permissions: FreefallPermissions
  requiredRecipients: string[]
  acceptedRecipients: string[]
}

export type RemoteAskMessage = {
  text: string
  origin: 'remote'
  caller: GhostCaller
  hold: boolean
}

export type RemoteResult = {
  outcome: 'done' | 'failed' | 'waiting'
  corrected: string
  summary: string
  elapsedMs: number
}

/** What the bridge talks to. Production is the helper behind Corner. Tests pass a stand-in. */
export type GhostHelper = {
  status(): GhostHelperStatus | null
  mode(): FreefallMode
  acceptRemote(): boolean
  ask(message: RemoteAskMessage): Promise<RemoteResult>
}

export type GhostEstadoReply = {
  encendido: boolean
  listo: boolean
  modo: string
  permisosQueFaltan: string[]
  fase: FreefallPhase
  destinatariosSinAceptar: string[]
}

export type GhostHacerEstado = 'terminó' | 'falló' | 'esperando a Dani' | 'no acepta' | 'sin llave'

export type GhostHacerReply = {
  quePaso: string
  textoCorregido: string
  estado: GhostHacerEstado
  tardoMs: number
}

export type RemoteOrderLog = {
  at: string
  caller: GhostCaller
  text: string
  result: string
  elapsedMs: number
}

const ON: ReadonlySet<FreefallPhase> = new Set([
  'needs-consent',
  'starting',
  'ready',
  'working',
  'error'
])

export function isDelicateOrder(text: string): boolean {
  const folded = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return folded.split(/[^\p{L}\p{N}]+/u).some((word) => DELICATE.has(word))
}

export function remoteOrderLogLine(entry: RemoteOrderLog): string {
  return JSON.stringify({
    at: entry.at,
    caller: entry.caller,
    text: entry.text,
    result: entry.result,
    elapsedMs: entry.elapsedMs
  })
}

export function parseRemoteResult(line: string): RemoteResult | null {
  const trimmed = line.trim()
  if (!trimmed) {
    return null
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null
  }
  const record = parsed as Record<string, unknown>
  if (record.type !== 'remoteResult') {
    return null
  }
  const outcome = record.outcome
  if (outcome !== 'done' && outcome !== 'failed' && outcome !== 'waiting') {
    return null
  }
  if (typeof record.corrected !== 'string' || typeof record.summary !== 'string') {
    return null
  }
  if (
    typeof record.elapsedMs !== 'number' ||
    !Number.isFinite(record.elapsedMs) ||
    record.elapsedMs < 0
  ) {
    return null
  }
  return {
    outcome,
    corrected: record.corrected,
    summary: record.summary,
    elapsedMs: record.elapsedMs
  }
}

export function ghostEstado(helper: GhostHelper): GhostEstadoReply {
  const status = helper.status()
  const missing = status
    ? (Object.keys(PERMISSION_LABEL) as (keyof FreefallPermissions)[])
        .filter((id) => status.permissions[id] !== 'granted')
        .map((id) => PERMISSION_LABEL[id])
    : []
  const accepted = new Set(status?.acceptedRecipients ?? [])
  const pending = (status?.requiredRecipients ?? []).filter((name) => {
    const trimmed = name.trim()
    return trimmed.length > 0 && !accepted.has(trimmed)
  })
  return {
    encendido: status !== null && ON.has(status.phase),
    listo: status?.phase === 'ready',
    modo: MODE_LABEL[helper.mode()],
    permisosQueFaltan: missing,
    fase: status?.phase ?? 'off',
    destinatariosSinAceptar: pending
  }
}

export async function ghostHacer(
  helper: GhostHelper,
  texto: string,
  opts: {
    caller: GhostCaller
    hasKey: boolean
    now?: () => number
    log?: (entry: RemoteOrderLog) => void | Promise<void>
  }
): Promise<GhostHacerReply> {
  if (!opts.hasKey) {
    return { quePaso: GHOST_NO_KEY, textoCorregido: '', estado: 'sin llave', tardoMs: 0 }
  }
  const text = texto.trim()
  const now = opts.now ?? Date.now
  if (!helper.acceptRemote()) {
    const reply: GhostHacerReply = {
      quePaso: GHOST_REMOTE_OFF,
      textoCorregido: text,
      estado: 'no acepta',
      tardoMs: 0
    }
    await opts.log?.({
      at: new Date(now()).toISOString(),
      caller: opts.caller,
      text,
      result: reply.estado,
      elapsedMs: 0
    })
    return reply
  }
  if (!text) {
    return { quePaso: 'La orden está vacía.', textoCorregido: '', estado: 'falló', tardoMs: 0 }
  }
  const started = now()
  const hold = isDelicateOrder(text)
  let result: RemoteResult
  try {
    result = await helper.ask({ text, origin: 'remote', caller: opts.caller, hold })
  } catch {
    result = {
      outcome: 'failed',
      corrected: text,
      summary: 'No pude hablar con Ghost.',
      elapsedMs: 0
    }
  }
  const elapsed = result.elapsedMs > 0 ? result.elapsedMs : Math.max(0, now() - started)
  // A failed ask never reached the bubble. Hold still means Dani, unless Ghost could not take it.
  const waiting = result.outcome === 'waiting' || (hold && result.outcome !== 'failed')
  const reply: GhostHacerReply = waiting
    ? {
        quePaso: GHOST_WAITING,
        textoCorregido: result.corrected || text,
        estado: 'esperando a Dani',
        tardoMs: elapsed
      }
    : {
        quePaso: result.summary,
        textoCorregido: result.corrected || text,
        estado: result.outcome === 'done' ? 'terminó' : 'falló',
        tardoMs: elapsed
      }
  await opts.log?.({
    at: new Date(now()).toISOString(),
    caller: opts.caller,
    text,
    result: reply.estado,
    elapsedMs: reply.tardoMs
  })
  return reply
}
