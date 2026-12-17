import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import {
  FREEFALL_PERMISSIONS,
  type FreefallPermissionId,
  type FreefallPermissionState,
  type FreefallSnapshot
} from '../../../../../shared/freefall/types'
import { Button } from '../../ui/button'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsGroup } from '../section-layout/SettingsGroup'

const PERMISSION_LABEL: Record<FreefallPermissionId, string> = {
  screen: 'Screen',
  accessibility: 'Accessibility',
  microphone: 'Microphone',
  speech: 'Speech'
}

const PERMISSION_STATE: Record<FreefallPermissionState, string> = {
  granted: 'Granted',
  missing: 'Missing',
  'not-asked': 'Not requested'
}

export function FreefallPermissionsGroup({
  snapshot,
  onOpenPermission
}: {
  snapshot: FreefallSnapshot
  onOpenPermission: (permission: FreefallPermissionId) => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <SettingsGroup title={t('freefall.permissions', 'Permissions')}>
      {FREEFALL_PERMISSIONS.map((id) => {
        const state = snapshot.permissions[id]
        return (
          <SettingsRow
            key={id}
            label={t(`freefall.permission.${id}`, PERMISSION_LABEL[id])}
            control={
              state === 'granted' ? (
                <span className="text-xs text-muted-foreground">
                  {t('freefall.permissionState.granted', PERMISSION_STATE.granted)}
                </span>
              ) : (
                <span className="flex flex-wrap items-center justify-end gap-3">
                  <span className="text-xs text-muted-foreground">
                    {t(`freefall.permissionState.${state}`, PERMISSION_STATE[state])}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenPermission(id)}
                  >
                    {t('freefall.open', 'Open')}
                  </Button>
                </span>
              )
            }
          />
        )
      })}
      <div data-settings-row="" data-freefall-end="" className="py-2 text-xs text-muted-foreground">
        {t('freefall.version', 'Version {{value0}}', {
          value0: snapshot.engineVersion || '—'
        })}
      </div>
    </SettingsGroup>
  )
}
