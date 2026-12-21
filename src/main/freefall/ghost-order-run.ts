import { mkdir, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sendFreefall, type FreefallRun } from './lifecycle'
import { failRemoteWaiters, freefallRemoteBusy, sendRemoteAsk } from './remote-order'
import {
  GHOST_REMOTE_OFF,
  isDelicateOrder,
  remoteOrderLogLine,
  type GhostCaller,
  type GhostHelper,
  type RemoteOrderLog,
  type RemoteResult
} from './ghost-bridge'
import {
  GhostOrderBook,
  avancePorPaso,
  avisoDe,
  ghostOrderOpen,
  ghostOrderView,
  type GhostOrder,
  type GhostOrderView
} from './ghost-orders'
import type { FreefallServiceDeps } from './service-types'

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

export function attachGhostOrders(
  deps: FreefallServiceDeps,
  run: FreefallRun,
  helper: GhostHelper
): {
  ghostEncargar(text: string, caller: GhostCaller): GhostOrderView
  ghostComoVa(id?: string): GhostOrderView
  ghostParar(id?: string): GhostOrderView
} {
  const clockNow = deps.now ?? Date.now
  const book = new GhostOrderBook(
    deps.dataDir ? join(deps.dataDir, 'encargos.json') : null,
    clockNow
  )
  for (const order of book.load()) {
    const text = avisoDe(order)
    if (text) {
      deps.tellCaller?.(order.caller, text)
    }
  }

  const viewOf = (order: GhostOrder): GhostOrderView => ghostOrderView(order, clockNow())

  const announce = (order: GhostOrder): void => {
    const text = avisoDe(order)
    if (!text) {
      return
    }
    deps.tellCaller?.(order.caller, text)
    if (order.estado === 'esperando a Dani') {
      deps.notifyDani?.(text)
    }
  }

  const closed = (quePaso: string, estado: GhostOrder['estado'] = 'falló'): GhostOrderView => ({
    id: '',
    estado,
    avance: 0,
    paso: '',
    resumen: '',
    tardoMs: 0,
    quePaso
  })

  const finishNow = (text: string, caller: GhostCaller, resumen: string): GhostOrderView => {
    const order = book.add({
      text,
      caller,
      estado: 'falló',
      avance: 0,
      paso: 'No se pudo.',
      resumen,
      fin: new Date(clockNow()).toISOString()
    })
    announce(order)
    return viewOf(order)
  }

  const applyResult = (id: string, result: RemoteResult): void => {
    const current = book.get(id)
    if (!current || !ghostOrderOpen(current.estado)) {
      return
    }
    const fin = new Date(clockNow()).toISOString()
    if (result.outcome === 'waiting') {
      const next = book.update(id, {
        estado: 'esperando a Dani',
        paso: 'Espera a Dani.',
        resumen: result.summary || 'esperando a Dani'
      })
      if (next) {
        announce(next)
      }
      return
    }
    const done = result.outcome === 'done'
    const next = book.update(id, {
      estado: done ? 'terminó' : 'falló',
      avance: done ? 100 : current.avance,
      paso: done ? 'Hecho.' : 'No se pudo.',
      resumen: result.summary || (done ? 'Hecho.' : 'Ghost no dijo por qué.'),
      fin
    })
    if (!next) {
      return
    }
    announce(next)
    void rememberRemoteOrder(deps.dataDir, {
      at: fin,
      caller: next.caller,
      text: next.text,
      result: next.estado,
      elapsedMs: result.elapsedMs
    })
  }

  const begin = (id: string): void => {
    const order = book.get(id)
    if (!order || order.estado !== 'recibido') {
      return
    }
    if (!run.child) {
      const failed = book.update(id, {
        estado: 'falló',
        paso: 'No se pudo.',
        resumen: 'Ghost no está encendido.',
        fin: new Date(clockNow()).toISOString()
      })
      if (failed) {
        announce(failed)
      }
      return
    }
    run.remoteListener = {
      onStep(step) {
        const current = book.get(id)
        if (!current || !ghostOrderOpen(current.estado)) {
          return
        }
        book.update(id, { avance: avancePorPaso(step.index), paso: step.text })
      },
      onResult(result) {
        applyResult(id, result)
      }
    }
    book.update(id, { estado: 'trabajando', avance: 10, paso: 'Trabajando.' })
    sendRemoteAsk(run, {
      text: order.text,
      origin: 'remote',
      caller: order.caller,
      hold: isDelicateOrder(order.text)
    })
  }

  const stopOrder = (order: GhostOrder): GhostOrderView => {
    const started = order.estado !== 'recibido'
    const stopped = book.update(order.id, {
      estado: 'parado',
      paso: 'Parado.',
      resumen: 'Parado.',
      fin: new Date(clockNow()).toISOString()
    })
    failRemoteWaiters(run, 'Parado.')
    if (started) {
      sendFreefall(run, { type: 'stop' })
    }
    if (stopped) {
      announce(stopped)
    }
    return stopped ? viewOf(stopped) : viewOf(order)
  }

  return {
    ghostEncargar(text, caller) {
      const active = book.active()
      if (active) {
        return { ...viewOf(active), quePaso: 'Ghost ya está en una orden' }
      }
      if (freefallRemoteBusy(run)) {
        return closed('Ghost ya está en una orden', 'trabajando')
      }
      const trimmed = text.trim()
      if (!trimmed) {
        return finishNow(text, caller, 'La orden está vacía.')
      }
      if (!helper.acceptRemote()) {
        return finishNow(trimmed, caller, GHOST_REMOTE_OFF)
      }
      if (!run.child) {
        return finishNow(trimmed, caller, 'Ghost no está encendido.')
      }
      const order = book.add({
        text: trimmed,
        caller,
        estado: 'recibido',
        avance: 0,
        paso: 'Recibido.',
        resumen: '',
        fin: null
      })
      const snapshot = viewOf(order)
      queueMicrotask(() => begin(order.id))
      return snapshot
    },
    ghostComoVa(id) {
      const order = id ? book.get(id) : book.last()
      if (!order) {
        return closed(id ? 'No está esa orden.' : 'No hay encargos.')
      }
      return viewOf(order)
    },
    ghostParar(id) {
      if (!id) {
        const active = book.active()
        if (active) {
          return stopOrder(active)
        }
        if (freefallRemoteBusy(run)) {
          failRemoteWaiters(run, 'Parado.')
          sendFreefall(run, { type: 'stop' })
          return closed('Parado.', 'parado')
        }
        return closed('No hay encargos.')
      }
      const order = book.get(id)
      if (!order) {
        return closed('No está esa orden.')
      }
      if (!ghostOrderOpen(order.estado)) {
        return { ...viewOf(order), quePaso: 'Esa orden ya no está en curso.' }
      }
      return stopOrder(order)
    }
  }
}
