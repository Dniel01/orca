import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { GhostCallerName as GhostCaller } from '../../shared/freefall/ghost-caller'

/** What Claude or Grok can ask about. 100 only when the order really finished. */
export const GHOST_ORDER_STATES = [
  'recibido',
  'trabajando',
  'esperando a Dani',
  'terminó',
  'falló',
  'parado'
] as const

export type GhostOrderEstado = (typeof GHOST_ORDER_STATES)[number]

export type GhostOrder = {
  id: string
  text: string
  caller: GhostCaller
  estado: GhostOrderEstado
  avance: number
  paso: string
  resumen: string
  inicio: string
  fin: string | null
}

export type GhostOrderView = {
  id: string
  estado: GhostOrderEstado
  avance: number
  paso: string
  resumen: string
  tardoMs: number
  quePaso: string
}

const OPEN: ReadonlySet<GhostOrderEstado> = new Set(['recibido', 'trabajando', 'esperando a Dani'])
const KEEP = 20

export function ghostOrderOpen(estado: GhostOrderEstado): boolean {
  return OPEN.has(estado)
}

/** No total of steps: 10 once it starts, then a bit per step, never 100 until it finishes. */
export function avancePorPaso(index: number): number {
  if (!Number.isInteger(index) || index < 1) {
    return 10
  }
  return Math.min(90, 10 + index * 8)
}

export function quePasoDe(order: GhostOrder): string {
  switch (order.estado) {
    case 'recibido':
      return 'Recibido.'
    case 'trabajando':
      return order.paso || 'Trabajando.'
    case 'esperando a Dani':
      return 'esperando a Dani'
    case 'terminó':
      return order.resumen || 'Hecho.'
    case 'falló':
      return order.resumen || 'No pude.'
    case 'parado':
      return 'Parado.'
    default: {
      const never: never = order.estado
      return never
    }
  }
}

export function avisoDe(order: GhostOrder): string | null {
  const clip = order.text.length > 120 ? `${order.text.slice(0, 119)}…` : order.text
  switch (order.estado) {
    case 'esperando a Dani':
      return `Ghost espera a Dani: «${clip}». Código ${order.id}.`
    case 'falló':
      return `Ghost no pudo. ${order.resumen} Código ${order.id}.`
    case 'parado':
      return `Ghost paró la orden. Código ${order.id}.`
    case 'terminó':
      return `Ghost terminó. ${order.resumen} Código ${order.id}.`
    default:
      return null
  }
}

export function ghostOrderView(order: GhostOrder, now: number): GhostOrderView {
  const start = Date.parse(order.inicio)
  const end = order.fin ? Date.parse(order.fin) : now
  const tardoMs =
    Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, Math.round(end - start)) : 0
  return {
    id: order.id,
    estado: order.estado,
    avance: order.avance,
    paso: order.paso,
    resumen: order.resumen,
    tardoMs,
    quePaso: quePasoDe(order)
  }
}

type OrderPatch = Partial<Omit<GhostOrder, 'id' | 'caller' | 'text' | 'inicio'>>

export class GhostOrderBook {
  private orders: GhostOrder[] = []

  constructor(
    private readonly file: string | null,
    private readonly now: () => number
  ) {}

  /** Orders that were still open are now failed. The caller should tell whoever asked. */
  load(): GhostOrder[] {
    if (!this.file) {
      return []
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(readFileSync(this.file, 'utf8'))
    } catch {
      return []
    }
    const rows = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === 'object' &&
          Array.isArray((parsed as { orders?: unknown }).orders)
        ? (parsed as { orders: unknown[] }).orders
        : []
    const kept: GhostOrder[] = []
    for (const row of rows) {
      const order = orderFrom(row)
      if (order) {
        kept.push(order)
      }
    }
    this.orders = kept.slice(-KEEP)
    const settled: GhostOrder[] = []
    const stamp = new Date(this.now()).toISOString()
    for (const order of this.orders) {
      if (!ghostOrderOpen(order.estado)) {
        continue
      }
      order.estado = 'falló'
      order.resumen = 'Se cortó al reiniciar.'
      order.paso = 'Se cortó.'
      order.fin = stamp
      if (order.avance >= 100) {
        order.avance = 90
      }
      settled.push(order)
    }
    if (settled.length > 0) {
      this.save()
    }
    return settled
  }

  active(): GhostOrder | undefined {
    return this.orders.findLast((order) => ghostOrderOpen(order.estado))
  }

  last(): GhostOrder | undefined {
    return this.orders.at(-1)
  }

  get(id: string): GhostOrder | undefined {
    return this.orders.find((order) => order.id === id)
  }

  add(input: {
    text: string
    caller: GhostCaller
    estado: GhostOrderEstado
    avance: number
    paso: string
    resumen: string
    fin: string | null
  }): GhostOrder {
    const order: GhostOrder = {
      id: freshId(this.orders),
      text: input.text,
      caller: input.caller,
      estado: input.estado,
      avance: clampAvance(input.estado, input.avance),
      paso: input.paso,
      resumen: input.resumen,
      inicio: new Date(this.now()).toISOString(),
      fin: input.fin
    }
    this.orders.push(order)
    this.orders = this.orders.slice(-KEEP)
    this.save()
    return order
  }

  update(id: string, patch: OrderPatch): GhostOrder | undefined {
    const order = this.get(id)
    if (!order) {
      return undefined
    }
    if (patch.estado !== undefined) {
      order.estado = patch.estado
    }
    if (patch.paso !== undefined) {
      order.paso = patch.paso
    }
    if (patch.resumen !== undefined) {
      order.resumen = patch.resumen
    }
    if (patch.fin !== undefined) {
      order.fin = patch.fin
    }
    if (patch.avance !== undefined || patch.estado === 'terminó') {
      order.avance = clampAvance(order.estado, patch.avance ?? order.avance)
    }
    this.save()
    return order
  }

  private save(): void {
    if (!this.file) {
      return
    }
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      const tmp = `${this.file}.tmp`
      writeFileSync(tmp, `${JSON.stringify({ orders: this.orders.slice(-KEEP) })}\n`, {
        encoding: 'utf8',
        mode: 0o600
      })
      renameSync(tmp, this.file)
    } catch {
      // A full disk must not hide the answer Ghost already has in memory.
    }
  }
}

function clampAvance(estado: GhostOrderEstado, avance: number): number {
  if (estado === 'terminó') {
    return 100
  }
  if (!Number.isFinite(avance) || avance < 0) {
    return 0
  }
  return Math.min(90, Math.round(avance))
}

function freshId(orders: readonly GhostOrder[]): string {
  const taken = new Set(orders.map((order) => order.id))
  for (;;) {
    const id = `ord_${randomBytes(4).toString('hex')}`
    if (!taken.has(id)) {
      return id
    }
  }
}

function orderFrom(row: unknown): GhostOrder | null {
  if (!row || typeof row !== 'object') {
    return null
  }
  const record = row as Record<string, unknown>
  const estado = record.estado
  if (typeof estado !== 'string' || !(GHOST_ORDER_STATES as readonly string[]).includes(estado)) {
    return null
  }
  if (record.caller !== 'claude' && record.caller !== 'grok') {
    return null
  }
  if (typeof record.id !== 'string' || typeof record.text !== 'string') {
    return null
  }
  if (typeof record.inicio !== 'string') {
    return null
  }
  return {
    id: record.id,
    text: record.text,
    caller: record.caller,
    estado: estado as GhostOrderEstado,
    avance: typeof record.avance === 'number' ? record.avance : 0,
    paso: typeof record.paso === 'string' ? record.paso : '',
    resumen: typeof record.resumen === 'string' ? record.resumen : '',
    inicio: record.inicio,
    fin: typeof record.fin === 'string' ? record.fin : null
  }
}
