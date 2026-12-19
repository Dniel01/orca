import type { GhostCaller, GhostEstadoReply, GhostHacerReply } from './ghost-bridge'

export type GhostRuntimeApi = {
  ghostStatus(): GhostEstadoReply
  ghostAsk(text: string, caller: GhostCaller): Promise<GhostHacerReply>
}

let current: GhostRuntimeApi | null = null

export function setGhostRuntime(next: GhostRuntimeApi): void {
  current = next
}

export function ghostRuntime(): GhostRuntimeApi | null {
  return current
}
