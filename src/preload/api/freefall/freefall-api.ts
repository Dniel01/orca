import type {
  FreefallPermissionId,
  FreefallSettingsPatch,
  FreefallSnapshot
} from '../../../shared/freefall/types'

export type FreefallApi = {
  getStatus: () => Promise<FreefallSnapshot>
  setEnabled: (enabled: boolean) => Promise<FreefallSnapshot>
  updateSettings: (patch: FreefallSettingsPatch) => Promise<FreefallSnapshot>
  acceptRecipients: (shown: string[]) => Promise<{ accepted: boolean; snapshot: FreefallSnapshot }>
  openPermission: (permission: FreefallPermissionId) => Promise<void>
  retry: () => Promise<FreefallSnapshot>
  stop: () => Promise<void>
  onStatus: (listener: (snapshot: FreefallSnapshot) => void) => () => void
}
