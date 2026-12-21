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
  saveJevKey: (key: string) => Promise<FreefallSnapshot>
  clearJevKey: () => Promise<FreefallSnapshot>
  onStatus: (listener: (snapshot: FreefallSnapshot) => void) => () => void
  onOpenShortcuts: (listener: () => void) => () => void
  onOpenGhost: (listener: () => void) => () => void
}
