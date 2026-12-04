import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ensureOrcaRuntimeReady } from './orca-app-launch.mts'
import { runTool } from './tool-response.mts'
import type { CliStatusResult } from '../../src/shared/remote-runtime/session-graph/runtime-session-contracts.ts'

export function registerStatusTool(server: McpServer): void {
  server.registerTool(
    'status',
    {
      description:
        'NeXus Orca runtime and app health via `orca status`. Starts the app in the background if needed and waits up to 60s for runtime.state ready.',
      inputSchema: {}
    },
    async () => runTool(async () => compactStatus(await ensureOrcaRuntimeReady()))
  )
}

function compactStatus(status: CliStatusResult) {
  return {
    appRunning: status.app?.running ?? false,
    runtime: status.runtime?.state ?? null,
    reachable: status.runtime?.reachable ?? false,
    appVersion: status.runtime?.appVersion ?? null
  }
}
