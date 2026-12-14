import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import {
  GUIDE_REPLY_CHANNEL,
  GUIDE_REQUEST_CHANNEL,
  type GuideRendererReply,
  type GuideRendererRequest
} from '../../../shared/guide/guide-contract'

export const guideApi = {
  onRequest: (callback: (request: GuideRendererRequest) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, request: GuideRendererRequest): void =>
      callback(request)
    ipcRenderer.on(GUIDE_REQUEST_CHANNEL, listener)
    return () => ipcRenderer.removeListener(GUIDE_REQUEST_CHANNEL, listener)
  },
  reply: (reply: GuideRendererReply): void => {
    ipcRenderer.send(GUIDE_REPLY_CHANNEL, reply)
  }
} satisfies PreloadApi['guide']
