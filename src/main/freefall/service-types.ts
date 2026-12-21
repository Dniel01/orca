import type {
  FreefallAvailability,
  FreefallPreferences,
  FreefallSnapshot,
  FreefallUiLanguage
} from '../../shared/freefall/types'

export type FreefallStreamChunk = string | Uint8Array

export type FreefallChild = {
  stdin: { write(chunk: string): void }
  stdout: { on(event: 'data', cb: (chunk: FreefallStreamChunk) => void): void }
  stderr: { on(event: 'data', cb: (chunk: FreefallStreamChunk) => void): void }
  on(event: 'exit', cb: (code: number | null, signal: NodeJS.Signals | null) => void): void
  on(event: 'error', cb: (error: Error) => void): void
  kill(signal?: NodeJS.Signals): void
  killed: boolean
}

export type FreefallLaunchSpec = {
  program: string
  args: string[]
  env: Record<string, string>
}

export type FreefallClock = {
  schedule(ms: number, fn: () => void): () => void
}

export type FreefallServiceDeps = {
  spawn: (spec: FreefallLaunchSpec) => FreefallChild
  clock: FreefallClock
  readPreferences: () => unknown
  writePreferences: (next: FreefallPreferences) => void
  userEnvironment: () => Promise<Record<string, string | undefined>>
  availability: () => FreefallAvailability
  resolveLaunch: () => { program: string; args: string[] } | null
  uiLanguage: () => FreefallUiLanguage
  logStderr: (text: string) => void
  onSnapshot: (snapshot: FreefallSnapshot) => void
  /** The mascot asked to open Ajustes › Ghost › Atajos. */
  onOpenShortcuts?: () => void
  /** The mascot asked to open Ajustes › Ghost, on the accept notice. */
  onOpenGhost?: () => void
  /** The pet asked to turn Ghost off. */
  onTurnOff?: () => void
  /** Ghost's data folder. Remote orders are appended here, never what was on screen. */
  dataDir?: string
  now?: () => number
  /** A finished, failed, stopped or waiting order, into the caller's reply mailbox. */
  tellCaller?: (caller: 'claude' | 'grok', text: string) => void
  /** Only when the order is waiting for Dani, on this Mac. */
  notifyDani?: (text: string) => void
  /** Loads the sealed key into memory. The value never crosses this boundary. */
  prepare?: () => Promise<void>
  readJevKey?: () => string
  jevKeySaved?: () => boolean
  saveJevKey?: (key: string) => Promise<void>
  clearJevKey?: () => Promise<void>
}
