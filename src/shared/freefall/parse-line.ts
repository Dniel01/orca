import {
  FREEFALL_PERMISSIONS,
  type FreefallActivity,
  type FreefallPermissionState,
  type FreefallPermissions,
  type FreefallPhase,
  type FreefallStatus
} from './types'

const PHASES = new Set<FreefallPhase>([
  'off',
  'needs-consent',
  'starting',
  'ready',
  'working',
  'error'
])
const ACTIVITIES = new Set<FreefallActivity>([
  'idle',
  'listening',
  'thinking',
  'working',
  'waiting'
])
const PERMISSION_STATES = new Set<FreefallPermissionState>(['granted', 'missing', 'not-asked'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readEnum<T extends string>(value: unknown, allowed: Set<T>): T | null {
  return typeof value === 'string' && allowed.has(value as T) ? (value as T) : null
}

function readMillis(value: unknown): number | null | undefined {
  if (value === null) {
    return null
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined
  }
  return value
}

function readStrings(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    return null
  }
  return value
}

function readProblem(value: unknown): FreefallStatus['problem'] | undefined {
  if (value === null) {
    return null
  }
  if (!isRecord(value) || typeof value.code !== 'string' || typeof value.message !== 'string') {
    return undefined
  }
  return { code: value.code, message: value.message }
}

function readPermissions(value: unknown): FreefallPermissions | null {
  if (!isRecord(value)) {
    return null
  }
  const permissions = {} as FreefallPermissions
  for (const id of FREEFALL_PERMISSIONS) {
    const state = readEnum(value[id], PERMISSION_STATES)
    if (!state) {
      return null
    }
    permissions[id] = state
  }
  return permissions
}

export type FreefallSettingsOpen = 'shortcuts' | 'ghost'

/** The mascot asked Corner to open Ajustes › Ghost. Anything else is ignored. */
export function parseFreefallOpenSettings(line: string): FreefallSettingsOpen | null {
  const trimmed = line.trim()
  if (!trimmed) {
    return null
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return null
  }
  if (!isRecord(parsed) || parsed.type !== 'openSettings' || parsed.pane !== 'freefall') {
    return null
  }
  if (parsed.section === 'freefall-shortcuts') {
    return 'shortcuts'
  }
  if (parsed.section === 'freefall') {
    return 'ghost'
  }
  return null
}

/** The pet asked Corner to turn Ghost off. Anything else is ignored. */
export function parseFreefallTurnOff(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) {
    return false
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return false
  }
  return isRecord(parsed) && parsed.type === 'turnOff'
}

/** One stdout line. Malformed lines are dropped; the helper's reply text never leaves this parser. */
export function parseFreefallLine(line: string): FreefallStatus | null {
  const trimmed = line.trim()
  if (!trimmed) {
    return null
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return null
  }
  if (!isRecord(parsed) || parsed.type !== 'status') {
    return null
  }
  const phase = readEnum(parsed.phase, PHASES)
  const activity = readEnum(parsed.activity, ACTIVITIES)
  const problem = readProblem(parsed.problem)
  const requiredRecipients = readStrings(parsed.requiredRecipients)
  const permissions = readPermissions(parsed.permissions)
  const apps = readStrings(parsed.apps)
  const lastResponseMs = readMillis(parsed.lastResponseMs)
  const lastModelMs = readMillis(parsed.lastModelMs)
  const lastDecisionMs =
    parsed.lastDecisionMs === undefined ? null : readMillis(parsed.lastDecisionMs)
  const lastCorrectionMs =
    parsed.lastCorrectionMs === undefined ? null : readMillis(parsed.lastCorrectionMs)
  if (
    !phase ||
    !activity ||
    problem === undefined ||
    !requiredRecipients ||
    !permissions ||
    !apps ||
    lastResponseMs === undefined ||
    lastModelMs === undefined ||
    lastDecisionMs === undefined ||
    lastCorrectionMs === undefined ||
    typeof parsed.shortcutTaken !== 'boolean' ||
    typeof parsed.engineVersion !== 'string'
  ) {
    return null
  }
  return {
    type: 'status',
    phase,
    activity,
    problem,
    requiredRecipients,
    permissions,
    shortcutTaken: parsed.shortcutTaken,
    lastResponseMs,
    lastModelMs,
    lastDecisionMs,
    lastCorrectionMs,
    apps,
    engineVersion: parsed.engineVersion
  }
}
