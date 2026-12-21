import { GhostAskParams } from '../../../../../shared/rpc-contract/freefall/ghost-params'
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
  })
]
