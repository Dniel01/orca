import type { GhostCaller, GhostEstadoReply, GhostHacerReply } from './ghost-bridge'
import type { GhostOrderView } from './ghost-orders'

export type GhostRuntimeApi = {
  ghostStatus(): GhostEstadoReply
  ghostAsk(text: string, caller: GhostCaller): Promise<GhostHacerReply>
  ghostEncargar(text: string, caller: GhostCaller): GhostOrderView
  ghostComoVa(id?: string): GhostOrderView
  ghostParar(id?: string): GhostOrderView
}

let current: GhostRuntimeApi | null = null

export function setGhostRuntime(next: GhostRuntimeApi): void {
  current = next
}

export function ghostRuntime(): GhostRuntimeApi | null {
  return current
}
