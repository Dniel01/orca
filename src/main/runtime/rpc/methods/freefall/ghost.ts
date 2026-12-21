import {
  GhostAskParams,
  GhostEncargarParams,
  GhostOrderParams
} from '../../../../../shared/rpc-contract/freefall/ghost-params'
import { ghostRuntime } from '../../../../freefall/ghost-runtime'
import { defineMethod } from '../../core'

const asleep = {
  encendido: false,
  listo: false,
  modo: 'en segundo plano',
  permisosQueFaltan: [] as string[],
  fase: 'off' as const,
  destinatariosSinAceptar: [] as string[]
}

const ghostOff = {
  id: '',
  estado: 'falló' as const,
  avance: 0,
  paso: '',
  resumen: '',
  tardoMs: 0,
  quePaso: 'Ghost no está encendido.'
}

export const GHOST_METHODS = [
  defineMethod({
    name: 'freefall.ghostStatus',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: () => ghostRuntime()?.ghostStatus() ?? asleep
  }),
  defineMethod({
    name: 'freefall.ghostAsk',
    permission: 'workspace',
    share: 'not-shared',
    params: GhostAskParams,
    handler: (params) => {
      const runtime = ghostRuntime()
      if (!runtime) {
        return {
          quePaso: 'Ghost no está encendido.',
          textoCorregido: params.text.trim(),
          estado: 'falló' as const,
          tardoMs: 0
        }
      }
      return runtime.ghostAsk(params.text, params.caller)
    }
  }),
  defineMethod({
    name: 'freefall.ghostEncargar',
    permission: 'workspace',
    share: 'not-shared',
    params: GhostEncargarParams,
    handler: (params) => {
      const runtime = ghostRuntime()
      if (!runtime) {
        return { ...ghostOff, resumen: ghostOff.quePaso }
      }
      return runtime.ghostEncargar(params.text, params.caller)
    }
  }),
  defineMethod({
    name: 'freefall.ghostOrder',
    permission: 'workspace',
    share: 'not-shared',
    params: GhostOrderParams,
    handler: (params) => ghostRuntime()?.ghostComoVa(params.id) ?? ghostOff
  }),
  defineMethod({
    name: 'freefall.ghostStop',
    permission: 'workspace',
    share: 'not-shared',
    params: GhostOrderParams,
    handler: (params) => ghostRuntime()?.ghostParar(params.id) ?? ghostOff
  })
]
