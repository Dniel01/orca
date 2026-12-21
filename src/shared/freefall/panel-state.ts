import { resolveFreefallPreferences } from './defaults'
import { captureRecipients } from './recipients'
import {
  emptyFreefallPermissions,
  FREEFALL_PERMISSIONS,
  FREEFALL_PROBLEM_TEXT,
  type FreefallAvailability,
  type FreefallPermissionId,
  type FreefallSnapshot
} from './types'

export type FreefallStatusKind =
  | 'off'
  | 'starting'
  | 'ready'
  | 'permission'
  | 'error'
  | 'unavailable'
  | 'missing'
  | 'consent'

export type FreefallPanelFlags = {
  status: FreefallStatusKind
  consentVisible: boolean
  openPermissionIds: readonly FreefallPermissionId[]
  problemText: string | null
  retryVisible: boolean
}

export function seedFreefallSnapshot(
  stored: unknown,
  availability: FreefallAvailability = 'available'
): FreefallSnapshot {
  const preferences = resolveFreefallPreferences(stored)
  return {
    availability,
    preferences,
    phase:
      availability === 'available' ? (preferences.enabled ? 'starting' : 'off') : 'unavailable',
    activity: 'idle',
    problemCode: null,
    problemMessage: null,
    requiredRecipients: captureRecipients(preferences, false),
    permissions: emptyFreefallPermissions(),
    shortcutTaken: false,
    lastResponseMs: null,
    lastModelMs: null,
    lastDecisionMs: null,
    lastCorrectionMs: null,
    jevKeySaved: false,
    apps: [],
    engineVersion: '',
    retryable: false
  }
}

function consentPending(snapshot: FreefallSnapshot): boolean {
  const accepted = new Set(snapshot.preferences.acceptedRecipients.map((name) => name.trim()))
  return snapshot.requiredRecipients.some((name) => {
    const trimmed = name.trim()
    return trimmed.length > 0 && !accepted.has(trimmed)
  })
}

function permissionMissing(snapshot: FreefallSnapshot): boolean {
  const values = FREEFALL_PERMISSIONS.map((id) => snapshot.permissions[id])
  const reported = values.some((value) => value !== 'not-asked')
  return reported && values.some((value) => value !== 'granted')
}

export function freefallStatusKind(snapshot: FreefallSnapshot): FreefallStatusKind {
  if (snapshot.availability === 'unsupported') {
    return 'unavailable'
  }
  if (snapshot.availability === 'missing') {
    return 'missing'
  }
  if (!snapshot.preferences.enabled) {
    return 'off'
  }
  if (snapshot.retryable) {
    return 'error'
  }
  if (consentPending(snapshot)) {
    return 'consent'
  }
  if (permissionMissing(snapshot)) {
    return 'permission'
  }
  if (snapshot.phase === 'error') {
    return 'error'
  }
  if (snapshot.phase === 'ready' || snapshot.phase === 'working') {
    return 'ready'
  }
  return 'starting'
}

function problemTextFor(snapshot: FreefallSnapshot): string | null {
  if (permissionMissing(snapshot) || snapshot.problemCode === null) {
    return null
  }
  if (snapshot.problemCode === 'unknown') {
    const message = snapshot.problemMessage?.trim() ?? ''
    return message.length > 0 ? message : FREEFALL_PROBLEM_TEXT.unknown
  }
  return FREEFALL_PROBLEM_TEXT[snapshot.problemCode]
}

export function describeFreefallPanel(snapshot: FreefallSnapshot): FreefallPanelFlags {
  const status = freefallStatusKind(snapshot)
  const quiet = status === 'off' || status === 'unavailable' || status === 'missing'
  return {
    status,
    consentVisible: status === 'consent',
    openPermissionIds: FREEFALL_PERMISSIONS.filter((id) => snapshot.permissions[id] !== 'granted'),
    problemText: quiet ? null : problemTextFor(snapshot),
    retryVisible: status === 'error' && snapshot.retryable
  }
}
