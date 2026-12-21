import { mkdir, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  GHOST_REMOTE_OFF,
  GHOST_WAITING,
  remoteOrderLogLine,
  type GhostHacerReply,
  type RemoteOrderLog
} from './ghost-bridge'
import { ghostOrderView, quePasoDe, type GhostOrder } from './ghost-orders'
import type { FreefallClock } from './service-types'

export async function rememberRemoteOrder(
  dir: string | undefined,
  entry: RemoteOrderLog
): Promise<void> {
  if (!dir) {
    return
  }
  try {
    await mkdir(dir, { recursive: true })
    await appendFile(join(dir, 'ordenes.jsonl'), `${remoteOrderLogLine(entry)}\n`, 'utf8')
  } catch {
    // A full disk must not hide what Ghost answered.
  }
}

/** A running order with no step and no result for this long is released. */
export const GHOST_STALL_MS = 120_000
/** How long «esperando a Dani» stays open. */
export const GHOST_WAIT_DANI_MS = 5 * 60 * 1000
export const GHOST_STALL_SUMMARY = 'Ghost se quedó parado sin avanzar.'
export const GHOST_WAIT_SUMMARY = 'Dani no contestó a tiempo.'

const CLIP = 120

/** The refusal names the order that is in the way and what it is doing. */
export function ocupadoPor(order: Pick<GhostOrder, 'text' | 'estado'>): string {
  const clip = order.text.length > CLIP ? `${order.text.slice(0, CLIP - 1)}…` : order.text
  const medio =
    order.estado === 'esperando a Dani'
      ? `esperando que Dani diga sí a: «${clip}»`
      : order.estado === 'trabajando'
        ? `trabajando en: «${clip}»`
        : `recién recibida: «${clip}»`
  return `Ghost ya está en una orden: ${medio}.`
}

export function ghostAskReply(order: GhostOrder, elapsedMs: number, now: number): GhostHacerReply {
  const estado: GhostHacerReply['estado'] =
    order.resumen === GHOST_REMOTE_OFF
      ? 'no acepta'
      : order.estado === 'terminó'
        ? 'terminó'
        : order.estado === 'esperando a Dani'
          ? 'esperando a Dani'
          : 'falló'
  const quePaso =
    estado === 'no acepta'
      ? GHOST_REMOTE_OFF
      : estado === 'esperando a Dani'
        ? GHOST_WAITING
        : order.resumen || quePasoDe(order)
  return {
    quePaso,
    textoCorregido: order.text,
    estado,
    tardoMs: elapsedMs > 0 ? elapsedMs : ghostOrderView(order, now).tardoMs
  }
}

/** One silence timer. Arming again cancels the previous deadline. */
export function createSilence(
  clock: FreefallClock,
  fire: (summary: string) => void
): { arm(ms: number, summary: string): void; disarm(): void } {
  let cancel: (() => void) | null = null
  return {
    arm(ms, summary) {
      cancel?.()
      cancel = clock.schedule(ms, () => {
        cancel = null
        fire(summary)
      })
    },
    disarm() {
      cancel?.()
      cancel = null
    }
  }
}

type AskWaiter = { id: string; resolve: (reply: GhostHacerReply) => void }

/** The one `ghost ask` that is waiting for this order to wait, finish or fail. */
export function createAskSlot(now: () => number): {
  wait(id: string): Promise<GhostHacerReply>
  settle(order: GhostOrder, elapsedMs: number): void
  busy(text: string, quePaso: string): GhostHacerReply
} {
  let waiter: AskWaiter | null = null
  return {
    wait(id) {
      return new Promise((resolve) => {
        waiter = { id, resolve }
      })
    },
    settle(order, elapsedMs) {
      if (!waiter || waiter.id !== order.id) {
        return
      }
      const pending = waiter
      waiter = null
      pending.resolve(ghostAskReply(order, elapsedMs, now()))
    },
    busy(text, quePaso) {
      return { quePaso, textoCorregido: text, estado: 'falló', tardoMs: 0 }
    }
  }
}
