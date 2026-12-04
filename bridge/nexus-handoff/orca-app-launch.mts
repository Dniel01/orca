import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { orcaAppBundlePath, orcaCliResult } from './orca-cli-call.mts'
import type { CliStatusResult } from '../../src/shared/remote-runtime/session-graph/runtime-session-contracts.ts'

const execFileAsync = promisify(execFile)
const READY_WAIT_MS = 60_000

export async function openOrcaAppInBackground(): Promise<void> {
  const app = orcaAppBundlePath()
  await execFileAsync('open', ['-g', '-a', app], { timeout: 15_000 })
}

export async function waitForOrcaRuntimeReady(timeoutMs = READY_WAIT_MS): Promise<CliStatusResult> {
  const started = Date.now()
  let last: CliStatusResult | undefined
  while (Date.now() - started < timeoutMs) {
    try {
      const status = (await orcaCliResult(['status'])) as CliStatusResult
      last = status
      if (status?.runtime?.state === 'ready') {
        return status
      }
    } catch {
      // Orca may still be booting.
    }
    await delay(500)
  }
  throw new Error(
    last
      ? `Timed out waiting for Orca runtime (last state: ${last.runtime?.state ?? 'unknown'}).`
      : 'Timed out waiting for Orca runtime; is the app installed?'
  )
}

export async function ensureOrcaRuntimeReady(): Promise<CliStatusResult> {
  try {
    const status = (await orcaCliResult(['status'])) as CliStatusResult
    if (status?.runtime?.state === 'ready') {
      return status
    }
  } catch {
    // Fall through to launch.
  }
  await openOrcaAppInBackground()
  return waitForOrcaRuntimeReady()
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
