import {
  resolveFreefallPreferences,
  shortcutPatchWithoutDuplicates
} from '../../shared/freefall/defaults'
import type { FreefallPreferences, FreefallSettingsPatch } from '../../shared/freefall/types'

export function applyFreefallSettingsPatch(
  current: FreefallPreferences,
  patch: FreefallSettingsPatch
): FreefallPreferences {
  const next = shortcutPatchWithoutDuplicates(current, patch)
  const record = { ...next } as Record<string, unknown>
  if ('talkShortcut' in next) {
    record.talkShortcutChosen = true
  }
  const { acceptedRecipients: _ignored, enabled: _enabled, jevKey: _jevKey, ...rest } = record
  const merged = resolveFreefallPreferences(
    { ...current, ...rest, enabled: current.enabled },
    current.acceptedRecipients
  )
  // An app capture with no app would show the whole screen. Keep the capture already stored.
  const captureLeftBlank = merged.captureMode === 'app' && merged.captureApp.trim() === ''
  return captureLeftBlank
    ? resolveFreefallPreferences(
        {
          ...current,
          ...rest,
          enabled: current.enabled,
          captureMode: current.captureMode,
          captureApp: current.captureApp
        },
        current.acceptedRecipients
      )
    : merged
}
