import { app } from 'electron'
import { existsSync } from 'node:fs'
import { release } from 'node:os'
import { join } from 'node:path'
import { spawnProcess } from '@orca/process-host'
import { freefallUiLanguage } from '../../shared/freefall/defaults'
import type { FreefallPreferences } from '../../shared/freefall/types'
import { mainI18n } from '../i18n/main-i18n'
import { mainProcessState } from '../startup/main-process-state'
import { hostShellEnvironment } from '../runtime/agent-session/environment/structured-agent-shell-environment'
import { sendToAllFullWindows } from '../window/app-window-routing'
import { freefallAvailability } from './availability'
import { resolveFreefallLaunch } from './helper-path'
import { createJevKeyStore } from './jev-key-store'
import { createFreefallStderrLog } from './stderr-log'
import { notifyDaniWaiting, tellGhostCaller } from './ghost-mailbox'
import { setGhostRuntime } from './ghost-runtime'
import { createFreefallService, type FreefallChild, type FreefallService } from './service'

let service: FreefallService | null = null
let quitHooked = false
const jevKeys = createJevKeyStore()

function currentLaunch(): { program: string; args: string[] } | null {
  return resolveFreefallLaunch({
    packaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    appPath: app.getAppPath(),
    exists: existsSync
  })
}

function spawnHosted(spec: {
  program: string
  args: string[]
  env: Record<string, string>
}): FreefallChild {
  const child = spawnProcess({
    program: spec.program,
    args: spec.args,
    env: spec.env,
    stdio: 'pipe'
  })
  child.stdin.on('error', () => {})
  child.stdout.on('error', () => {})
  child.stderr.on('error', () => {})
  return {
    stdin: {
      write: (chunk) => {
        child.stdin.write(chunk)
      }
    },
    stdout: {
      on: (_event, cb) => {
        child.stdout.on('data', cb)
      }
    },
    stderr: {
      on: (_event, cb) => {
        child.stderr.on('data', cb)
      }
    },
    on: (event, cb) => {
      if (event === 'exit') {
        child.on('exit', cb)
        return
      }
      child.on('error', cb)
    },
    kill: (signal) => {
      child.kill(signal)
    },
    get killed() {
      return child.killed
    }
  }
}

export function freefallService(): FreefallService {
  if (!service) {
    const logStderr = createFreefallStderrLog(
      join(app.getPath('userData'), 'logs', 'freefall-stderr.log')
    )
    service = createFreefallService({
      spawn: spawnHosted,
      clock: {
        schedule(ms, fn) {
          const timer = setTimeout(fn, ms)
          timer.unref?.()
          return () => clearTimeout(timer)
        }
      },
      readPreferences: () => mainProcessState.store?.getSettings().freefall,
      writePreferences: (next: FreefallPreferences) => {
        mainProcessState.store?.updateSettings({ freefall: next }, { notifyListeners: true })
      },
      userEnvironment: async () => {
        try {
          return await hostShellEnvironment(false)
        } catch {
          return process.env
        }
      },
      availability: () =>
        freefallAvailability({
          platform: process.platform,
          arch: process.arch,
          darwinRelease: release(),
          helperFound: currentLaunch() !== null
        }),
      resolveLaunch: currentLaunch,
      uiLanguage: () => freefallUiLanguage(mainI18n.resolvedLanguage ?? mainI18n.language),
      logStderr,
      onSnapshot: (snapshot) => {
        sendToAllFullWindows('freefall:status', snapshot)
      },
      onOpenShortcuts: () => {
        sendToAllFullWindows('freefall:openShortcuts')
      },
      onOpenGhost: () => {
        sendToAllFullWindows('freefall:openGhost')
      },
      prepare: () => jevKeys.load(),
      readJevKey: () => jevKeys.peek(),
      jevKeySaved: () => jevKeys.saved(),
      saveJevKey: (key) => jevKeys.save(key),
      clearJevKey: () => jevKeys.clear(),
      dataDir: join(app.getPath('userData'), 'freefall'),
      tellCaller: tellGhostCaller,
      notifyDani: notifyDaniWaiting
    })
    setGhostRuntime(service)
  }
  return service
}

export function noteFreefallWindowReady(): void {
  const current = freefallService()
  if (!quitHooked) {
    quitHooked = true
    app.once('will-quit', () => {
      void current.quit()
    })
  }
  void current.startIfEnabled()
}

export function resendFreefallLanguage(): void {
  service?.resendSettings()
}
