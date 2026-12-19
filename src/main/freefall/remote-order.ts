import { parseRemoteResult, type RemoteAskMessage, type RemoteResult } from './ghost-bridge'
import type { FreefallRun } from './lifecycle'
import type { FreefallServiceDeps } from './service-types'

const REMOTE_WAIT_MS = 120_000

export type RemoteWaiter = (result: RemoteResult) => void

export function failRemoteWaiters(run: FreefallRun, summary: string): void {
  const waiting = run.remoteWaiters.splice(0)
  const result: RemoteResult = { outcome: 'failed', corrected: '', summary, elapsedMs: 0 }
  for (const done of waiting) {
    done(result)
  }
}

function waitFreefallRemote(
  deps: FreefallServiceDeps,
  run: FreefallRun,
  timeoutMs: number
): Promise<RemoteResult> {
  return new Promise((resolve) => {
    let settled = false
    const finish: RemoteWaiter = (result) => {
      if (settled) {
        return
      }
      settled = true
      cancel()
      const index = run.remoteWaiters.indexOf(finish)
      if (index !== -1) {
        run.remoteWaiters.splice(index, 1)
      }
      resolve(result)
    }
    const cancel = deps.clock.schedule(timeoutMs, () => {
      finish({
        outcome: 'failed',
        corrected: '',
        summary: 'Tardó demasiado.',
        elapsedMs: timeoutMs
      })
    })
    run.remoteWaiters.push(finish)
  })
}

function sendRemoteAsk(run: FreefallRun, message: RemoteAskMessage): void {
  if (!run.child) {
    return
  }
  try {
    run.child.stdin.write(
      `${JSON.stringify({
        type: 'ask',
        text: message.text,
        origin: 'remote',
        caller: message.caller,
        hold: message.hold
      })}\n`
    )
  } catch {
    // A closed pipe surfaces again as an exit, which owns the retry.
  }
}

export function askFreefallRemote(
  deps: FreefallServiceDeps,
  run: FreefallRun,
  message: RemoteAskMessage
): Promise<RemoteResult> {
  if (!run.child) {
    return Promise.resolve({
      outcome: 'failed',
      corrected: message.text,
      summary: 'Ghost no está encendido.',
      elapsedMs: 0
    })
  }
  if (run.remoteWaiters.length > 0) {
    return Promise.resolve({
      outcome: 'failed',
      corrected: message.text,
      summary: 'Ghost ya está en una orden.',
      elapsedMs: 0
    })
  }
  const pending = waitFreefallRemote(deps, run, REMOTE_WAIT_MS)
  sendRemoteAsk(run, message)
  return pending
}

export function takeFreefallRemoteLine(run: FreefallRun, line: string): boolean {
  const remote = parseRemoteResult(line)
  if (!remote) {
    return false
  }
  run.remoteWaiters[0]?.(remote)
  return true
}
