import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  FreefallMode,
  FreefallSettingsPatch,
  FreefallSnapshot
} from '../../../../../shared/freefall/types'
import { SettingsSegmentedControl } from '../form-controls/SettingsSegmentedControl'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { FreefallPromptBlock } from './FreefallPromptBlock'

const MODE_LABEL: Record<FreefallMode, string> = {
  background: 'Background',
  drive: 'With my mouse',
  guide: 'Just guide me',
  'dry-run': 'Just tell me'
}

const MODE_HINT: Record<FreefallMode, string> = {
  background: 'It works without taking your mouse.',
  drive: 'It uses your mouse and your keyboard.',
  guide: 'It points to where to tap, and you do the click.',
  'dry-run': 'It says what it would do, without touching anything.'
}

export function FreefallModeGroup({
  snapshot,
  drivePrompt,
  onPatch,
  onRequestDrive,
  onConfirmDrive,
  onCancelDrive
}: {
  snapshot: FreefallSnapshot
  drivePrompt: boolean
  onPatch: (patch: FreefallSettingsPatch) => void
  onRequestDrive: () => void
  onConfirmDrive: () => void
  onCancelDrive: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const prefs = snapshot.preferences

  return (
    <SettingsGroup
      title={t('freefall.mode', 'How it acts')}
      description={t('freefall.stopHint', 'Press Esc twice to stop it.')}
    >
      <div data-settings-row="" className="space-y-2 py-3">
        <SettingsSegmentedControl
          ariaLabel={t('freefall.mode', 'How it acts')}
          equalWidth
          wrap
          value={prefs.mode}
          onChange={(mode) => {
            if (mode === 'drive' && !prefs.driveConsent) {
              onRequestDrive()
              return
            }
            onPatch({ mode })
          }}
          options={(Object.keys(MODE_LABEL) as FreefallMode[]).map((mode) => ({
            value: mode,
            label: t(`freefall.modeLabel.${mode}`, MODE_LABEL[mode])
          }))}
        />
        <p className="text-xs text-muted-foreground">
          {t(`freefall.modeHint.${prefs.mode}`, MODE_HINT[prefs.mode])}
        </p>
      </div>
      {drivePrompt ? (
        <FreefallPromptBlock
          text={t(
            'freefall.driveConfirm',
            'It will move your mouse and keyboard while it works. Press Esc twice to stop it.'
          )}
          confirmLabel={t('freefall.driveContinue', 'Continue')}
          declineLabel={t('freefall.notNow', 'Not now')}
          onConfirm={onConfirmDrive}
          onDecline={onCancelDrive}
        />
      ) : null}
    </SettingsGroup>
  )
}
