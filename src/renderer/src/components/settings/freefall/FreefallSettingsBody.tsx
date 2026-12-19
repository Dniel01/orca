import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import {
  describeFreefallPanel,
  type FreefallStatusKind
} from '../../../../../shared/freefall/panel-state'
import type {
  FreefallPermissionId,
  FreefallSettingsPatch,
  FreefallSnapshot
} from '../../../../../shared/freefall/types'
import { Switch } from '../../ui/switch'
import { SettingsSection } from '../section-layout/SettingsSection'
import type { SettingsSearchEntry } from '../search/settings-search'
import { FreefallCaptureGroup } from './FreefallCaptureGroup'
import { FreefallConsentGroup } from './FreefallConsentGroup'
import { FreefallJevGroup } from './FreefallJevGroup'
import { FreefallModeGroup } from './FreefallModeGroup'
import { FreefallModelGroup } from './FreefallModelGroup'
import { FreefallPermissionsGroup } from './FreefallPermissionsGroup'
import { FreefallRemoteGroup } from './FreefallRemoteGroup'
import { FreefallTalkGroup } from './FreefallTalkGroup'

const STATUS_TEXT: Record<Exclude<FreefallStatusKind, 'consent'>, string> = {
  off: 'Off',
  starting: 'Starting',
  ready: 'Ready',
  permission: 'A permission is missing',
  error: "Won't start",
  unavailable: 'Not available',
  missing: 'Not available in this version'
}

export type FreefallSettingsHandlers = {
  onSetEnabled: (enabled: boolean) => void
  onPatch: (patch: FreefallSettingsPatch) => void
  onAccept: (shown: string[]) => void
  onDecline: () => void
  onOpenPermission: (permission: FreefallPermissionId) => void
  onRetry: () => void
  onRequestDrive: () => void
  onConfirmDrive: () => void
  onCancelDrive: () => void
  onSaveJevKey: (key: string) => void | Promise<void>
  onClearJevKey: () => void | Promise<void>
}

export function FreefallSettingsView({
  snapshot,
  drivePrompt,
  searchEntries,
  onSetEnabled,
  onPatch,
  onAccept,
  onDecline,
  onOpenPermission,
  onRetry,
  onRequestDrive,
  onConfirmDrive,
  onCancelDrive,
  onSaveJevKey,
  onClearJevKey
}: {
  snapshot: FreefallSnapshot
  drivePrompt: boolean
  searchEntries: SettingsSearchEntry[]
} & FreefallSettingsHandlers): React.JSX.Element {
  const t = useTranslate()
  const flags = describeFreefallPanel(snapshot)
  const statusText =
    flags.status === 'consent'
      ? null
      : t(`freefall.status.${flags.status}`, STATUS_TEXT[flags.status])

  return (
    <SettingsSection
      id="freefall"
      className="@container/shortcut-row"
      title={t('freefall.title', 'Ghost')}
      description={
        <>
          {t('freefall.tagline', 'Talk, and it happens on your screen.')}
          {statusText ? <span className="mt-1 block text-xs">{statusText}</span> : null}
        </>
      }
      headerAction={
        <Switch
          checked={snapshot.preferences.enabled}
          onCheckedChange={onSetEnabled}
          aria-label={t('freefall.title', 'Ghost')}
        />
      }
      searchEntries={searchEntries}
    >
      <FreefallConsentGroup snapshot={snapshot} onAccept={onAccept} onDecline={onDecline} />
      <FreefallModelGroup snapshot={snapshot} onPatch={onPatch} onRetry={onRetry} />
      <FreefallJevGroup
        snapshot={snapshot}
        onPatch={onPatch}
        onSaveJevKey={onSaveJevKey}
        onClearJevKey={onClearJevKey}
      />
      <FreefallTalkGroup snapshot={snapshot} onPatch={onPatch} />
      <FreefallRemoteGroup snapshot={snapshot} onPatch={onPatch} />
      <FreefallModeGroup
        snapshot={snapshot}
        drivePrompt={drivePrompt}
        onPatch={onPatch}
        onRequestDrive={onRequestDrive}
        onConfirmDrive={onConfirmDrive}
        onCancelDrive={onCancelDrive}
      />
      <FreefallCaptureGroup snapshot={snapshot} onPatch={onPatch} />
      <FreefallPermissionsGroup snapshot={snapshot} onOpenPermission={onOpenPermission} />
    </SettingsSection>
  )
}
