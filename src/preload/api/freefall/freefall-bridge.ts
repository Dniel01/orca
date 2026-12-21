import { ipcRenderer } from 'electron'
import type {
  FreefallPermissionId,
  FreefallSettingsPatch,
  FreefallSnapshot
} from '../../../shared/freefall/types'
import type { PreloadApi } from '../../api-types'
import { subscribeToIpc } from '../subscribe-to-ipc'

export const freefallApi = {
  getStatus: (): Promise<FreefallSnapshot> => ipcRenderer.invoke('freefall:getStatus'),
  setEnabled: (enabled: boolean): Promise<FreefallSnapshot> =>
    ipcRenderer.invoke('freefall:setEnabled', enabled),
  updateSettings: (patch: FreefallSettingsPatch): Promise<FreefallSnapshot> =>
    ipcRenderer.invoke('freefall:updateSettings', patch),
  acceptRecipients: (shown: string[]): Promise<{ accepted: boolean; snapshot: FreefallSnapshot }> =>
    ipcRenderer.invoke('freefall:acceptRecipients', shown),
  openPermission: (permission: FreefallPermissionId): Promise<void> =>
    ipcRenderer.invoke('freefall:openPermission', permission),
  retry: (): Promise<FreefallSnapshot> => ipcRenderer.invoke('freefall:retry'),
  stop: (): Promise<void> => ipcRenderer.invoke('freefall:stop'),
  saveJevKey: (key: string): Promise<FreefallSnapshot> =>
    ipcRenderer.invoke('freefall:saveJevKey', key),
  clearJevKey: (): Promise<FreefallSnapshot> => ipcRenderer.invoke('freefall:clearJevKey'),
  onStatus: (listener: (snapshot: FreefallSnapshot) => void): (() => void) =>
    subscribeToIpc('freefall:status', (_event, snapshot: FreefallSnapshot) => {
      listener(snapshot)
    }),
  onOpenShortcuts: (listener: () => void): (() => void) =>
    subscribeToIpc('freefall:openShortcuts', () => {
      listener()
    }),
  onOpenGhost: (listener: () => void): (() => void) =>
    subscribeToIpc('freefall:openGhost', () => {
      listener()
    })
} satisfies PreloadApi['freefall']
