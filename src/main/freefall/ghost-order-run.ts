import { join } from 'node:path'
import { sendFreefall, type FreefallRun } from './lifecycle'
import { failRemoteWaiters, freefallRemoteBusy, sendRemoteAsk } from './remote-order'
import {
  GHOST_REMOTE_OFF,
  isDelicateOrder,
  type GhostCaller,
  type GhostHacerReply,
  type GhostHelper,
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
import {
  GHOST_STALL_MS,
  GHOST_STALL_SUMMARY,
  GHOST_WAIT_DANI_MS,
  GHOST_WAIT_SUMMARY,
  createAskSlot,
  createSilence,
  ghostAskReply,
  ocupadoPor,
  rememberRemoteOrder
} from './ghost-order-watch'
import type { FreefallServiceDeps } from './service-types'

export { rememberRemoteOrder } from './ghost-order-watch'

export function attachGhostOrders(
  deps: FreefallServiceDeps,
  run: FreefallRun,
  helper: GhostHelper
) {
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
  const asks = createAskSlot(clockNow)
  let silenceId = ''
  const silence = createSilence(deps.clock, (summary) => {
    const current = book.get(silenceId)
    if (!current || !ghostOrderOpen(current.estado)) {
      return
    }
    run.remoteListener = null
    applyResult(current.id, {
      outcome: 'failed',
      corrected: current.text,
      summary,
      elapsedMs: 0
    })
    failRemoteWaiters(run, summary)
    sendFreefall(run, { type: 'stop' })
  })

  const arm = (id: string, ms: number, summary: string): void => {
    silenceId = id
    silence.arm(ms, summary)
  }

  const logged = (
    order: GhostOrder,
    elapsedMs: number,
    result: string = order.estado
  ): Promise<void> =>
    rememberRemoteOrder(deps.dataDir, {
      at: new Date(clockNow()).toISOString(),
      caller: order.caller,
      text: order.text,
      result,
      elapsedMs
    }).then(() => asks.settle(order, elapsedMs))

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
        arm(id, GHOST_WAIT_DANI_MS, GHOST_WAIT_SUMMARY)
        void logged(next, result.elapsedMs)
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
    silence.disarm()
    announce(next)
    void logged(next, result.elapsedMs)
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
        asks.settle(failed, 0)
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
        if (current.estado !== 'esperando a Dani') {
          arm(id, GHOST_STALL_MS, GHOST_STALL_SUMMARY)
        }
      },
      onResult(result) {
        applyResult(id, result)
      }
    }
    book.update(id, { estado: 'trabajando', avance: 10, paso: 'Trabajando.' })
    arm(id, GHOST_STALL_MS, GHOST_STALL_SUMMARY)
    sendRemoteAsk(run, {
      text: order.text,
      origin: 'remote',
      caller: order.caller,
      hold: isDelicateOrder(order.text)
    })
  }

  const stopOrder = (order: GhostOrder): GhostOrderView => {
    const started = order.estado !== 'recibido'
    silence.disarm()
    const stopped = book.update(order.id, {
      estado: 'parado',
      paso: 'Parado.',
      resumen: 'Parado.',
      fin: new Date(clockNow()).toISOString()
    })
    run.remoteListener = null
    failRemoteWaiters(run, 'Parado.')
    if (started) {
      sendFreefall(run, { type: 'stop' })
    }
    if (stopped) {
      announce(stopped)
      asks.settle(stopped, 0)
    }
    return stopped ? viewOf(stopped) : viewOf(order)
  }

  return {
    ghostEncargar(text: string, caller: GhostCaller) {
      const active = book.active()
      if (active) {
        return { ...viewOf(active), quePaso: ocupadoPor(active) }
      }
      if (freefallRemoteBusy(run)) {
        return closed('Ghost ya está en una orden.', 'trabajando')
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
    ghostAsk(text: string, caller: GhostCaller): Promise<GhostHacerReply> {
      const view = this.ghostEncargar(text, caller)
      if (view.quePaso.startsWith('Ghost ya está en una orden')) {
        return Promise.resolve(asks.busy(text.trim(), view.quePaso))
      }
      const order = view.id ? book.get(view.id) : undefined
      if (!order) {
        return Promise.resolve({
          quePaso: view.quePaso,
          textoCorregido: text.trim(),
          estado: 'falló',
          tardoMs: 0
        })
      }
      if (!ghostOrderOpen(order.estado)) {
        const result = order.resumen === GHOST_REMOTE_OFF ? 'no acepta' : order.estado
        return logged(order, 0, result).then(() => ghostAskReply(order, 0, clockNow()))
      }
      const pending = asks.wait(order.id)
      if (order.estado === 'recibido') {
        begin(order.id)
      }
      return pending
    },
    ghostComoVa(id?: string) {
      const order = id ? book.get(id) : book.last()
      if (!order) {
        return closed(id ? 'No está esa orden.' : 'No hay encargos.')
      }
      return viewOf(order)
    },
    ghostParar(id?: string) {
      if (!id) {
        const active = book.active()
        if (active) {
          return stopOrder(active)
        }
        silence.disarm()
        failRemoteWaiters(run, 'Parado.')
        sendFreefall(run, { type: 'stop' })
        return closed('Ghost estaba libre.', 'parado')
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
