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
}
