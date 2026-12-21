import { consentRecipients } from '../../shared/freefall/recipients'
import {
  emptyFreefallPermissions,
  freefallProblemCode,
  type FreefallAvailability,
  type FreefallPreferences,
  type FreefallSnapshot,
  type FreefallStatus
} from '../../shared/freefall/types'

export type FreefallSnapshotInput = {
  preferences: FreefallPreferences
  availability: FreefallAvailability
  retryable: boolean
  pendingRetry: boolean
  lastStatus: FreefallStatus | null
  jevKeySaved?: boolean
}

function problemMessageText(message: string): string | null {
  const trimmed = message.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function freefallSnapshot(input: FreefallSnapshotInput): FreefallSnapshot {
  const prefs = input.preferences
  const enabled = prefs.enabled
  const lastStatus = input.lastStatus
  let phase: FreefallSnapshot['phase'] = 'off'
  if (input.availability !== 'available') {
    phase = 'unavailable'
  } else if (!enabled) {
    phase = 'off'
  } else if (input.retryable) {
    phase = 'error'
  } else if (input.pendingRetry || !lastStatus) {
    phase = 'starting'
  } else {
    phase = lastStatus.phase
  }
  return {
    availability: input.availability,
    preferences: prefs,
    phase,
    activity: enabled && lastStatus && !input.pendingRetry ? lastStatus.activity : 'idle',
    problemCode: enabled ? freefallProblemCode(lastStatus?.problem?.code) : null,
    problemMessage:
      enabled && lastStatus?.problem ? problemMessageText(lastStatus.problem.message) : null,
    requiredRecipients: consentRecipients(
      prefs,
      input.jevKeySaved === true,
      lastStatus?.requiredRecipients ?? []
    ),
    permissions: lastStatus?.permissions ?? emptyFreefallPermissions(),
    shortcutTaken: lastStatus?.shortcutTaken ?? false,
    lastResponseMs: lastStatus?.lastResponseMs ?? null,
    lastModelMs: lastStatus?.lastModelMs ?? null,
    lastDecisionMs: lastStatus?.lastDecisionMs ?? null,
    lastCorrectionMs: lastStatus?.lastCorrectionMs ?? null,
    jevKeySaved: input.jevKeySaved === true,
    apps: lastStatus?.apps ?? [],
    engineVersion: lastStatus?.engineVersion ?? '',
    retryable: input.retryable && enabled
  }
}
