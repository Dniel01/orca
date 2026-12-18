import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { isFullTrustWindowSender } from '../window/app-window-registry'
import { freefallService } from './install'
import {
  FREEFALL_PERMISSIONS,
  type FreefallPermissionId,
  type FreefallSettingsPatch
} from '../../shared/freefall/types'

function assertDesktopSender(event: IpcMainInvokeEvent): void {
  if (event.sender.isDestroyed()) {
    throw new Error('Freefall is only available in the Corner desktop window.')
  }
  if (event.senderFrame !== event.sender.mainFrame || !isFullTrustWindowSender(event.sender)) {
    throw new Error('Freefall is only available in the Corner desktop window.')
  }
}

function isPermission(value: unknown): value is FreefallPermissionId {
  return typeof value === 'string' && (FREEFALL_PERMISSIONS as readonly string[]).includes(value)
}

function isPatch(value: unknown): value is FreefallSettingsPatch {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function registerFreefallHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('freefall:getStatus', (event) => {
    assertDesktopSender(event)
    return freefallService().getStatus()
  })
  ipc.handle('freefall:setEnabled', (event, enabled: unknown) => {
    assertDesktopSender(event)
    if (typeof enabled !== 'boolean') {
      throw new Error('enabled must be a boolean')
    }
    return freefallService().setEnabled(enabled)
  })
  ipc.handle('freefall:updateSettings', (event, patch: unknown) => {
    assertDesktopSender(event)
    if (!isPatch(patch)) {
      throw new Error('settings must be an object')
    }
    return freefallService().updateSettings(patch)
  })
  ipc.handle('freefall:acceptRecipients', (event, shown: unknown) => {
    assertDesktopSender(event)
    if (!Array.isArray(shown) || shown.some((item) => typeof item !== 'string')) {
      throw new Error('recipients must be a list of names')
    }
    return freefallService().acceptRecipients(shown)
  })
  ipc.handle('freefall:openPermission', (event, permission: unknown) => {
    assertDesktopSender(event)
    if (!isPermission(permission)) {
      throw new Error('Unknown permission')
    }
    freefallService().openPermission(permission)
  })
  ipc.handle('freefall:retry', (event) => {
    assertDesktopSender(event)
    return freefallService().retry()
  })
  ipc.handle('freefall:stop', (event) => {
    assertDesktopSender(event)
    freefallService().stop()
  })
  ipc.handle('freefall:saveJevKey', (event, key: unknown) => {
    assertDesktopSender(event)
    if (typeof key !== 'string') {
      throw new Error('key must be a string')
    }
    return freefallService().saveJevKey(key)
  })
  ipc.handle('freefall:clearJevKey', (event) => {
    assertDesktopSender(event)
    return freefallService().clearJevKey()
  })
}
