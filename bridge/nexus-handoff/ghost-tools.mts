import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { bridgeHasKey, ghostCaller, GHOST_NO_KEY } from '../../src/shared/freefall/ghost-caller.ts'
import { orcaCliResult } from './orca-cli-call.mts'
import { runTool } from './tool-response.mts'

const noKey = {
  quePaso: GHOST_NO_KEY,
  textoCorregido: '',
  estado: 'sin llave',
  tardoMs: 0
}

export function registerGhostTools(server: McpServer): void {
  server.registerTool(
    'ghost_estado',
    {
      description:
        'Dice si Ghost está encendido y listo, en qué modo está y qué permisos le faltan.',
      inputSchema: {}
    },
    async () => runTool(async () => orcaCliResult(['ghost', 'status']))
  )

  server.registerTool(
    'ghost_hacer',
    {
      description:
        'Le pasa una orden a Ghost, como si la hubieras escrito en la mascota. Espera como mucho 120 segundos. Borrar, enviar, pagar, comprar o publicar se queda esperando a Dani.',
      inputSchema: {
        texto: z.string().describe('La orden, en español sencillo.')
      }
    },
    async ({ texto }) =>
      runTool(async () => {
        if (!bridgeHasKey(process.env)) {
          return noKey
        }
        const caller = ghostCaller(process.env.ORCA_OUTSIDE_CALLER)
        if (!caller) {
          return noKey
        }
        return orcaCliResult(['ghost', 'ask', '--text', texto, '--caller', caller], true, 130_000)
      })
  )

  server.registerTool(
    'ghost_encargar',
    {
      description:
        'Le deja un encargo a Ghost y vuelve al momento, con un código para preguntar después. Borrar, enviar, pagar, comprar o publicar se queda esperando a Dani.',
      inputSchema: {
        texto: z.string().describe('La orden, en español sencillo.')
      }
    },
    async ({ texto }) =>
      runTool(async () => {
        if (!bridgeHasKey(process.env)) {
          return noKey
        }
        const caller = ghostCaller(process.env.ORCA_OUTSIDE_CALLER)
        if (!caller) {
          return noKey
        }
        return orcaCliResult(
          ['ghost', 'ask', '--text', texto, '--caller', caller, '--detach'],
          true,
          20_000
        )
      })
  )

  server.registerTool(
    'ghost_como_va',
    {
      description: 'Dice cómo va un encargo: estado, porcentaje, paso y resumen.',
      inputSchema: {
        id: z.string().optional().describe('El código del encargo. Sin él, el último.')
      }
    },
    async ({ id }) =>
      runTool(async () => {
        if (!bridgeHasKey(process.env)) {
          return noKey
        }
        const args = ['ghost', 'order']
        if (id) {
          args.push('--id', id)
        }
        return orcaCliResult(args, true, 20_000)
      })
  )

  server.registerTool(
    'ghost_parar',
    {
      description: 'Para el encargo que Ghost está haciendo y lo confirma.',
      inputSchema: {
        id: z.string().optional().describe('El código del encargo. Sin él, el que está en curso.')
      }
    },
    async ({ id }) =>
      runTool(async () => {
        if (!bridgeHasKey(process.env)) {
          return noKey
        }
        const args = ['ghost', 'stop']
        if (id) {
          args.push('--id', id)
        }
        return orcaCliResult(args, true, 20_000)
      })
  )
}
