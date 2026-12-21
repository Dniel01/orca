import { StringDecoder } from 'node:string_decoder'
import { freefallChildEnv } from './child-env'
import { freefallSettingsPayload, resolveFreefallPreferences } from '../../shared/freefall/defaults'
import {
  parseFreefallLine,
  parseFreefallOpenSettings,
  parseFreefallTurnOff
} from '../../shared/freefall/parse-line'
import type {
  FreefallPermissionId,
  FreefallPreferences,
  FreefallSnapshot,
  FreefallStatus
} from '../../shared/freefall/types'
import { appendFreefallStdout, decodeFreefallChunk } from './line-reader'
import { freefallRetryDelay } from './retry'
import { failRemoteWaiters, takeFreefallRemoteLine, type RemoteWaiter } from './remote-order'
import { redactFreefallSecret } from './redact-secret'
import { freefallSnapshot } from './snapshot'
import type { FreefallChild, FreefallServiceDeps } from './service-types'

const QUIT_KILL_MS = 2000

type HostMessage =
  | ReturnType<typeof freefallSettingsPayload>
  | { type: 'stop' }
  | { type: 'openPermission'; permission: FreefallPermissionId }
  | { type: 'refresh' }
  | { type: 'quit' }

export type FreefallRun = {
  child: FreefallChild | null
  generation: number
  endedGeneration: number
  expectingExit: boolean
  // Set only when Freefall is turned back on while the previous child is still quitting.
  restartWhenFree: boolean
  userStopped: boolean
  failures: number
  retryable: boolean
  pendingRetry: boolean
  lastStatus: FreefallStatus | null
  cancelRetry: (() => void) | null
  cancelKill: (() => void) | null
  starting: Promise<void> | null
  remoteWaiters: RemoteWaiter[]
}

export function createFreefallRun(): FreefallRun {
  return {
    child: null,
    generation: 0,
    endedGeneration: -1,
    expectingExit: false,
    restartWhenFree: false,
    userStopped: false,
    failures: 0,
    retryable: false,
    pendingRetry: false,
    lastStatus: null,
    cancelRetry: null,
    cancelKill: null,
    starting: null,
    remoteWaiters: []
  }
}

function preferences(deps: FreefallServiceDeps): FreefallPreferences {
  return resolveFreefallPreferences(deps.readPreferences())
}

export function readFreefallSnapshot(
  deps: FreefallServiceDeps,
  run: FreefallRun
): FreefallSnapshot {
  return freefallSnapshot({
    preferences: preferences(deps),
    availability: deps.availability(),
    retryable: run.retryable,
    pendingRetry: run.pendingRetry,
    lastStatus: run.lastStatus,
    jevKeySaved: deps.jevKeySaved?.() === true
  })
}

export async function prepareFreefallKey(deps: FreefallServiceDeps): Promise<void> {
  if (!deps.prepare) {
    return
  }
  try {
    await deps.prepare()
  } catch {
    deps.logStderr('freefall: jev key could not be read\n')
  }
}

function publish(deps: FreefallServiceDeps, run: FreefallRun): void {
  deps.onSnapshot(readFreefallSnapshot(deps, run))
}

export function clearFreefallRetry(run: FreefallRun): void {
  run.cancelRetry?.()
  run.cancelRetry = null
}

function clearKill(run: FreefallRun): void {
  run.cancelKill?.()
  run.cancelKill = null
}

export function sendFreefall(run: FreefallRun, message: HostMessage): void {
  if (!run.child) {
    return
  }
  try {
    run.child.stdin.write(`${JSON.stringify(message)}\n`)
  } catch {
    // A closed pipe surfaces again as an exit, which owns the retry.
  }
}

export function sendFreefallSettings(deps: FreefallServiceDeps, run: FreefallRun): void {
  sendFreefall(
    run,
    freefallSettingsPayload(preferences(deps), deps.uiLanguage(), deps.readJevKey?.() ?? '')
  )
}

function applyStatus(deps: FreefallServiceDeps, run: FreefallRun, status: FreefallStatus): void {
  const secret = deps.readJevKey?.() ?? ''
  run.lastStatus = {
    ...status,
    problem: status.problem
      ? { code: status.problem.code, message: redactFreefallSecret(secret, status.problem.message) }
      : null,
    requiredRecipients: status.requiredRecipients.map((name) => redactFreefallSecret(secret, name)),
    apps: status.apps.map((name) => redactFreefallSecret(secret, name))
  }
  if (status.phase === 'ready' || status.phase === 'working') {
    run.failures = 0
    run.retryable = false
    run.pendingRetry = false
  }
  publish(deps, run)
}

function failAndRetry(deps: FreefallServiceDeps, run: FreefallRun): void {
  const delay = freefallRetryDelay(run.failures)
  if (delay === null) {
    run.retryable = true
    run.pendingRetry = false
    publish(deps, run)
    return
  }
  run.failures += 1
  run.pendingRetry = true
  clearFreefallRetry(run)
  run.cancelRetry = deps.clock.schedule(delay, () => {
    run.cancelRetry = null
    void spawnFreefall(deps, run)
  })
  publish(deps, run)
}

function onChildEnded(deps: FreefallServiceDeps, run: FreefallRun, ended: number): void {
  if (ended !== run.generation || run.endedGeneration === ended) {
    return
  }
  run.endedGeneration = ended
  failRemoteWaiters(run, 'Ghost se detuvo.')
  if (run.child && run.generation === ended) {
    run.child = null
  }
  clearKill(run)
  if (run.restartWhenFree && !run.userStopped && preferences(deps).enabled) {
    run.restartWhenFree = false
    run.expectingExit = false
    run.pendingRetry = false
    publish(deps, run)
    void spawnFreefall(deps, run)
    return
  }
  if (run.expectingExit || run.userStopped || !preferences(deps).enabled) {
    run.pendingRetry = false
    publish(deps, run)
    return
  }
  failAndRetry(deps, run)
}

function attach(
  deps: FreefallServiceDeps,
  run: FreefallRun,
  next: FreefallChild,
  born: number
): void {
  const stdoutDecoder = new StringDecoder('utf8')
  const stderrDecoder = new StringDecoder('utf8')
  const stdout = { buffer: '' }
  next.stdout.on('data', (chunk) => {
    if (born !== run.generation) {
      return
    }
    appendFreefallStdout(stdout, decodeFreefallChunk(stdoutDecoder, chunk), (line) => {
      if (takeFreefallRemoteLine(run, line)) {
        return
      }
      const open = parseFreefallOpenSettings(line)
      if (open === 'shortcuts') {
        deps.onOpenShortcuts?.()
        return
      }
      if (open === 'ghost') {
        deps.onOpenGhost?.()
        return
      }
      if (parseFreefallTurnOff(line)) {
        deps.onTurnOff?.()
        return
      }
      const status = parseFreefallLine(line)
      if (status) {
        applyStatus(deps, run, status)
      }
    })
  })
  next.stderr.on('data', (chunk) => {
    if (born !== run.generation) {
      return
    }
    deps.logStderr(
      redactFreefallSecret(deps.readJevKey?.() ?? '', decodeFreefallChunk(stderrDecoder, chunk))
    )
  })
  next.on('exit', () => onChildEnded(deps, run, born))
  next.on('error', () => onChildEnded(deps, run, born))
}

async function spawnNow(deps: FreefallServiceDeps, run: FreefallRun): Promise<void> {
  if (run.userStopped || run.child || !preferences(deps).enabled) {
    return
  }
  await prepareFreefallKey(deps)
  if (deps.availability() !== 'available') {
    publish(deps, run)
    return
  }
  if (!deps.resolveLaunch()) {
    publish(deps, run)
    return
  }
  const env = freefallChildEnv(await deps.userEnvironment())
  if (
    run.userStopped ||
    run.child ||
    !preferences(deps).enabled ||
    deps.availability() !== 'available'
  ) {
    return
  }
  const launch = deps.resolveLaunch()
  if (!launch) {
    publish(deps, run)
    return
  }
  run.generation += 1
  const born = run.generation
  run.expectingExit = false
  run.pendingRetry = false
  let next: FreefallChild
  try {
    next = deps.spawn({ program: launch.program, args: [...launch.args], env })
  } catch {
    onChildEnded(deps, run, born)
    return
  }
  run.child = next
  attach(deps, run, next, born)
  sendFreefallSettings(deps, run)
  publish(deps, run)
}

export function spawnFreefall(deps: FreefallServiceDeps, run: FreefallRun): Promise<void> {
  if (run.child) {
    return Promise.resolve()
  }
  if (run.starting) {
    return run.starting
  }
  run.starting = spawnNow(deps, run).finally(() => {
    run.starting = null
  })
  return run.starting
}

export function requestFreefallQuit(deps: FreefallServiceDeps, run: FreefallRun): void {
  const current = run.child
  if (!current) {
    return
  }
  run.expectingExit = true
  const born = run.generation
  try {
    current.stdin.write(`${JSON.stringify({ type: 'quit' })}\n`)
  } catch {
    // The timer below still stops a child that never saw the line.
  }
  clearKill(run)
  run.cancelKill = deps.clock.schedule(QUIT_KILL_MS, () => {
    run.cancelKill = null
    if (run.generation === born && run.child === current && !current.killed) {
      current.kill('SIGKILL')
      if (run.child === current) {
        run.child = null
      }
      publish(deps, run)
    }
  })
}
