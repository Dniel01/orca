import type { GuideRendererReply, GuideRendererRequest } from '../../../shared/guide/guide-contract'

/** NeXus guide mode: main asks the window to point at a control; the window answers once per request. */
export type GuideApi = {
  onRequest: (callback: (request: GuideRendererRequest) => void) => () => void
  reply: (reply: GuideRendererReply) => void
}
