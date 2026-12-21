import type { FreefallRun } from './lifecycle'

export function clearFreefallKill(run: FreefallRun): void {
  run.cancelKill?.()
  run.cancelKill = null
}

export function clearFreefallRetry(run: FreefallRun): void {
  run.cancelRetry?.()
  run.cancelRetry = null
}
