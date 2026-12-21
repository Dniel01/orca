import { mkdir, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { resolveFreefallPreferences } from '../../shared/freefall/defaults'
import { acceptShownRecipients, consentRecipients } from '../../shared/freefall/recipients'
import {
  FREEFALL_PERMISSIONS,
  type FreefallPermissionId,
  type FreefallPreferences,
  type FreefallSettingsPatch,
  type FreefallSnapshot
} from '../../shared/freefall/types'
import {
  clearFreefallRetry,
  createFreefallRun,
  prepareFreefallKey,
  readFreefallSnapshot,
  requestFreefallQuit,
  sendFreefall,
  sendFreefallSettings,
  spawnFreefall
} from './lifecycle'
import { askFreefallRemote } from './remote-order'
import {
  ghostEstado,
  ghostHacer,
  remoteOrderLogLine,
  type GhostCaller,
  type RemoteOrderLog
} from './ghost-bridge'
import { applyFreefallSettingsPatch } from './settings-patch'
import type { FreefallServiceDeps } from './service-types'

export type {
  FreefallChild,
  FreefallClock,
  FreefallLaunchSpec,
  FreefallServiceDeps,
  FreefallStreamChunk
} from './service-types'

function isPermission(value: string): value is FreefallPermissionId {
  return (FREEFALL_PERMISSIONS as readonly string[]).includes(value)
}

async function rememberRemoteOrder(dir: string | undefined, entry: RemoteOrderLog): Promise<void> {
  if (!dir) {
    return
  }
  try {
    await mkdir(dir, { recursive: true })
    await appendFile(join(dir, 'ordenes.jsonl'), `${remoteOrderLogLine(entry)}\n`, 'utf8')
  } catch {
    // A full disk must not hide what Ghost answered.
  }
}

export function createFreefallService(incoming: FreefallServiceDeps) {
  const run = createFreefallRun()
  let turnOff = (): void => {}
  const deps: FreefallServiceDeps = {
    ...incoming,
    onTurnOff: () => {
      turnOff()
    }
  }

  const preferences = (): FreefallPreferences => resolveFreefallPreferences(deps.readPreferences())

  const snapshot = (): FreefallSnapshot => readFreefallSnapshot(deps, run)

  const helper = {
    status: () => {
      const status = run.lastStatus
      if (!status) {
        return null
      }
      const prefs = preferences()
      return {
        phase: status.phase,
        permissions: status.permissions,
        requiredRecipients: consentRecipients(
          prefs,
          deps.jevKeySaved?.() === true,
          status.requiredRecipients
        ),
        acceptedRecipients: prefs.acceptedRecipients
      }
    },
    mode: () => preferences().mode,
    acceptRemote: () => preferences().acceptRemoteOrders,
    ask: (message: Parameters<typeof askFreefallRemote>[2]) => askFreefallRemote(deps, run, message)
  }

  const write = (next: FreefallPreferences): void => {
    deps.writePreferences(resolveFreefallPreferences(next, next.acceptedRecipients))
  }

  const service = {
    snapshot,
    async startIfEnabled(): Promise<FreefallSnapshot> {
      await prepareFreefallKey(deps)
      if (preferences().enabled && !run.userStopped) {
        await spawnFreefall(deps, run)
      }
      return snapshot()
    },
    async setEnabled(enabled: boolean): Promise<FreefallSnapshot> {
      const current = preferences()
      if (enabled) {
        run.userStopped = false
        run.failures = 0
        run.retryable = false
        run.pendingRetry = false
        clearFreefallRetry(run)
        write({ ...current, enabled: true })
        if (run.child && run.expectingExit) {
          run.restartWhenFree = true
        }
        await spawnFreefall(deps, run)
        return snapshot()
      }
      run.restartWhenFree = false
      run.userStopped = true
      run.pendingRetry = false
      run.retryable = false
      run.failures = 0
      clearFreefallRetry(run)
      write({ ...current, enabled: false })
      requestFreefallQuit(deps, run)
      deps.onSnapshot(snapshot())
      return snapshot()
    },
    updateSettings(patch: FreefallSettingsPatch): FreefallSnapshot {
      const next = applyFreefallSettingsPatch(preferences(), patch)
      write(next)
      if (run.child) {
        sendFreefallSettings(deps, run)
      }
      deps.onSnapshot(snapshot())
      return snapshot()
    },
    acceptRecipients(shown: readonly string[]): { accepted: boolean; snapshot: FreefallSnapshot } {
      const current = preferences()
      const nextList = acceptShownRecipients(
        current.acceptedRecipients,
        consentRecipients(
          current,
          deps.jevKeySaved?.() === true,
          run.lastStatus?.requiredRecipients ?? []
        ),
        shown
      )
      if (!nextList) {
        return { accepted: false, snapshot: snapshot() }
      }
      write(resolveFreefallPreferences({ ...current, acceptedRecipients: nextList }, nextList))
      if (run.child) {
        sendFreefallSettings(deps, run)
      }
      deps.onSnapshot(snapshot())
      return { accepted: true, snapshot: snapshot() }
    },
    openPermission(permission: string): void {
      if (!isPermission(permission)) {
        throw new Error('Unknown permission')
      }
      sendFreefall(run, { type: 'openPermission', permission })
    },
    async retry(): Promise<FreefallSnapshot> {
      if (!run.retryable || !preferences().enabled) {
        return snapshot()
      }
      run.failures = 0
      run.retryable = false
      run.pendingRetry = false
      run.userStopped = false
      clearFreefallRetry(run)
      await spawnFreefall(deps, run)
      return snapshot()
    },
    stop(): void {
      sendFreefall(run, { type: 'stop' })
    },
    resendSettings(): void {
      if (run.child) {
        sendFreefallSettings(deps, run)
      }
    },
    async saveJevKey(key: string): Promise<FreefallSnapshot> {
      const trimmed = key.trim()
      if (!trimmed || /[\r\n]/.test(key)) {
        throw new Error('key must be a single line')
      }
      if (!deps.saveJevKey) {
        throw new Error('TypeSafe key could not be stored securely on this device')
      }
      await deps.saveJevKey(trimmed)
      if (run.child) {
        sendFreefallSettings(deps, run)
      }
      deps.onSnapshot(snapshot())
      return snapshot()
    },
    async clearJevKey(): Promise<FreefallSnapshot> {
      await deps.clearJevKey?.()
      if (run.child) {
        sendFreefallSettings(deps, run)
      }
      deps.onSnapshot(snapshot())
      return snapshot()
    },
    async quit(): Promise<void> {
      run.restartWhenFree = false
      run.userStopped = true
      run.pendingRetry = false
      clearFreefallRetry(run)
      requestFreefallQuit(deps, run)
    },
    async getStatus(): Promise<FreefallSnapshot> {
      await prepareFreefallKey(deps)
      if (run.child) {
        sendFreefall(run, { type: 'refresh' })
      }
      return snapshot()
    },
    ghostStatus() {
      return ghostEstado(helper)
    },
    ghostAsk(text: string, caller: GhostCaller) {
      return ghostHacer(helper, text, {
        caller,
        hasKey: true,
        log: (entry) => rememberRemoteOrder(deps.dataDir, entry)
      })
    }
  }
  turnOff = () => {
    void service.setEnabled(false)
  }
  return service
}

export type FreefallService = ReturnType<typeof createFreefallService>
